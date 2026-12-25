import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { openDatabase } from './database.js';

const prod = process.env.NODE_ENV === 'production' || !!process.env.RENDER;
const digest = value => createHash('sha256').update(value).digest();
if (!process.env.DADA_PASSWORD) throw new Error('Defina DADA_PASSWORD no ambiente ou no arquivo .env.');
if (prod && !process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL para persistir as mensagens.');
const password = digest(process.env.DADA_PASSWORD);
const db = await openDatabase(process.env.DATABASE_URL, process.env.DATA_DIR);
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.wav':'audio/wav'};
const assets = new Map();
for (const name of readdirSync('public')) {
  const type = mime[extname(name)];
  if (type) assets.set('/'+name, [type, readFileSync('public/'+name)]);
}

const sessions = new Map(), attempts = new Map(), streams = new Set();
const ttl = 12 * 60 * 60;
const cookie = (token, age) => 'dada='+token+'; Path=/; Max-Age='+age+'; HttpOnly; SameSite=Strict'+(prod?'; Secure':'');
const sid = req => /(?:^|; *)dada=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
const isAdmin = req => (sessions.get(sid(req)) || 0) > Date.now();
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
function json(res, data, status=200) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}
function login(req,res,data) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim();
  const ip = (prod && forwarded) || req.socket.remoteAddress;
  const now = Date.now();
  let limit = attempts.get(ip);
  if (!limit || limit.until <= now) limit = {n:0, until:now+60000};
  if (limit.n >= 6) fail(429,'Muitas tentativas. Espere um minuto.');
  if (typeof data.password !== 'string' || !timingSafeEqual(password, digest(data.password))) {
    limit.n++;
    attempts.set(ip,limit);
    fail(401,'Senha incorreta. Tente de novo.');
  }
  attempts.delete(ip);
  sessions.delete(sid(req));
  const token = randomBytes(32).toString('hex');
  sessions.set(token, now+ttl*1000);
  res.setHeader('Set-Cookie',cookie(token,ttl));
  json(res,{admin:true});
}

const page = rows => ({messages:rows.slice(0,100).reverse(), more:rows.length>100});
let latest = page(await db.history());
function send(res, packet) {
  if (res.destroyed || res.writableLength > 512*1024) return res.destroy();
  res.write(packet);
}
function broadcast(event,data) {
  const packet = 'event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n';
  for (const stream of streams) send(stream, packet);
}
let countTimer;
function count() {
  if (!countTimer) countTimer=setTimeout(()=>{
    countTimer=null;
    broadcast('presence',streams.size);
  },200);
}
function subscribe(req,res) {
  res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no','Cache-Control':'no-cache, no-transform'});
  res.write('retry: 2000\nevent: initial\ndata: '+JSON.stringify({...latest,admin:isAdmin(req)})+'\n\n');
  streams.add(res);
  count();
  res.once('close',()=>{streams.delete(res);count()});
}
setInterval(()=>{
  for (const [key,exp] of sessions) if (exp<=Date.now()) sessions.delete(key);
  for (const [key,v] of attempts) if (v.until<=Date.now()) attempts.delete(key);
  for (const stream of streams) send(stream, ': ping\n\n');
},15000).unref();

async function read(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json' ||
      (req.headers.origin && req.headers.origin !== (prod?'https://':'http://')+req.headers.host))
    fail(403,'Origem inválida.');
  const chunks=[];
  let size=0;
  for await(const chunk of req) {
    if ((size+=chunk.length)>16384) fail(413,'Conteúdo grande demais.');
    chunks.push(chunk);
  }
  let body;
  try { body=JSON.parse(Buffer.concat(chunks).toString()); } catch {}
  if (!body || typeof body !== 'object') fail(400,'Dados inválidos.');
  return body;
}
const validId = n => Number.isInteger(n) && n>0 && n<2147483647;
let queue=Promise.resolve();
async function mutate(path, data, res) {
  if (path==='/api/delete') {
    if (!validId(data.id)) fail(400,'Mensagem inválida.');
    if (await db.remove(data.id)) {
      latest.messages=latest.messages.filter(m=>m.id!==data.id);
      broadcast('removed',data.id);
      if (latest.more) latest=page(await db.history());
    }
    return json(res,{ok:true});
  }
  const body=typeof data.text==='string' ? data.text.trim() : '';
  if (!body || body.length>2000 || body.includes('\0')) fail(400,'Escreva de 1 a 2.000 caracteres.');
  if (!/^[a-f0-9-]{36}$/.test(data.token)) fail(400,'Identificador inválido.');
  const message=await db.add(data.token, body, new Date().toISOString());
  if (message) {
    latest.messages.push(message);
    if (latest.messages.length>100) {latest.more=true;latest.messages.shift()}
    broadcast('message',message);
  }
  json(res,{ok:true});
}

async function route(req,res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Cache-Control','no-store');
  const {pathname:path,searchParams:q}=new URL(req.url,'http://localhost');
  if(req.method==='GET') {
    const file=assets.get(path==='/'?'/index.html':path);
    if(file) {
      if (!/html|javascript|css/.test(file[0])) res.setHeader('Cache-Control','public, max-age=86400');
      res.writeHead(200,{'Content-Type':file[0]});
      return res.end(file[1]);
    }
    if(path==='/healthz') { await db.health(); return json(res,{ok:true}) }
    if(path==='/api/session') return json(res,{admin:isAdmin(req)});
    if(path==='/api/live') return subscribe(req,res);
    if(path==='/api/history') {
      const before=Number(q.get('before'));
      if(!validId(before)) fail(400,'Página inválida.');
      return json(res,page(await db.history(before)));
    }
    if(path==='/api/saved') {
      const ids=(q.get('ids')||'').split(',').map(Number);
      if(ids.length>200 || !ids.every(validId)) fail(400,'Lista inválida.');
      return json(res,await db.saved(ids));
    }
  }
  if(req.method==='POST') {
    const data=await read(req);
    if(path==='/api/login') return login(req,res,data);
    if(!isAdmin(req)) fail(401,'Entre como dada para continuar.');
    if(path==='/api/logout') {
      sessions.delete(sid(req));
      res.setHeader('Set-Cookie',cookie('',0));
      return json(res,{admin:false});
    }
    if(path==='/api/messages'||path==='/api/delete') {
      const result=queue.then(()=>mutate(path,data,res));
      queue=result.catch(()=>{});
      return result;
    }
  }
  fail(404,'Não encontrado.');
}
const server=createServer((req,res)=>{
  route(req,res).catch(error=>{
    if (!error.status) console.error('Erro no servidor:',error.code || error.name);
    if (!res.headersSent) json(res,{error:error.status?error.message:'Serviço indisponível. Tente de novo.'},error.status||503);
    else res.destroy();
  });
});
server.requestTimeout=15000;
server.listen(Number(process.env.PORT || 3000),prod?'0.0.0.0':'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+server.address().port;
  console.log('Chat do dada em '+url);
  if(!prod && process.platform==='win32' && process.argv.includes('--abrir')) {
    spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{stdio:'ignore',windowsHide:true})
      .on('error',()=>console.log('Abra o link acima no navegador.')).unref();
  }
});
function shutdown(){
  server.close(async()=>{await queue; await db.close();process.exit(0)});
  for (const stream of streams) stream.end();
  setTimeout(()=>process.exit(1),10000).unref();
}
process.once('SIGTERM',shutdown);
process.once('SIGINT',shutdown);
