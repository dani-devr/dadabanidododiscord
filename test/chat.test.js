import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

test('Acesso, transmissão, histórico e persistência', {timeout:30000}, async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dada-test-'));
  const password=randomUUID();
  let child,url;
  const controllers=[];
  async function stop() {
    controllers.splice(0).forEach(c=>c.abort());
    if(child && child.exitCode===null && !child.killed) {
      const done=once(child,'exit');
      child.kill();
      await done;
    }
  }
  t.after(async()=>{await stop();await rm(dir,{force:true,recursive:true,maxRetries:3})});
  async function start(){
    child=spawn(process.execPath,['server.js'],{env:{...process.env,
      PORT:'0', DATA_DIR:dir, WELCOME:'off', DADA_PASSWORD:password,
      NODE_ENV:'test',RENDER:'',DATABASE_URL:''}});
    child.stderr.pipe(process.stderr);
    const [out]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Falha ao iniciar')})]);
    url=out.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  }
  const post=(path,body,cookie='',origin=url)=>fetch(url+'/api/'+path,{
    method:'POST',headers:{'Content-Type':'application/json',cookie,origin},body:JSON.stringify(body)
  });
  const get=path=>fetch(url+path).then(r=>r.json());
  async function listen() {
    const controller=new AbortController();
    controllers.push(controller);
    const stream=await fetch(url+'/api/live',{signal:controller.signal});
    const reader=stream.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending='';
    return async function next(name){
      for(;;){
        const i=pending.indexOf('\n\n');
        if(i===-1) {
          const frame=await reader.read();
          if(frame.done) throw Error('Fluxo interrompido');
          pending+=frame.value;
          continue;
        }
        const packet=pending.slice(0,i);
        pending=pending.slice(i+2);
        if(packet.includes('event: '+name+'\n')) return JSON.parse(packet.split('data: ')[1]);
      }
    };
  }
  await start();
  assert.equal((await fetch(url+'/.env')).status,404);
  assert.equal((await fetch(url+'/server.js')).status,404);
  const msg={text:'<b>mensagem</b>',token:randomUUID()};
  assert.equal((await post('messages',msg)).status,401);
  assert.equal((await post('login',{password:'errada'})).status,401);
  const login=await post('login',{password});
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('messages',msg,cookie,'https://example.org')).status,403);
  assert.equal((await post('messages',{...msg,text:' '},cookie)).status,400);
  const listeners=await Promise.all([listen(),listen()]);
  for (const next of listeners) assert.equal((await next('initial')).messages.length,0);
  const sends=await Promise.all(Array.from({length:8},()=>post('messages',msg,cookie)));
  assert.ok(sends.every(r=>r.ok));
  for (const next of listeners) assert.equal((await next('message')).body,msg.text);
  for(let n=0;n<5;n++){
    const results=await Promise.all(Array.from({length:25},(_,i)=>post('messages',{text:String(n*25+i),token:randomUUID()},cookie)));
    assert.ok(results.every(r=>r.ok));
  }
  // Conflicting inserts may consume sequence numbers. Only order and uniqueness matter.
  const received=[];
  for(const next of listeners) {
    const ids=[];
    for(let i=0;i<125;i++) ids.push((await next('message')).id);
    assert.ok(ids.every((id,i)=>id>(ids[i-1]??1)));
    received.push(ids);
  }
  assert.deepEqual(received[0],received[1]);
  const recent=await get('/api/history?before=9999');
  assert.equal(recent.messages.length,100);
  assert.equal(recent.more,true);
  assert.equal((await get('/api/history?before='+recent.messages[0].id)).messages.length,26);
  assert.equal((await post('delete',{id:1})).status,401);
  assert.ok((await post('delete',{id:1},cookie)).ok);
  for(const next of listeners) assert.equal(await next('removed'),1);
  assert.ok((await post('logout',{},cookie)).ok);
  assert.equal((await post('messages',msg,cookie)).status,401);
  await stop();
  await start();
  const first=received[0].slice(0,2);
  assert.deepEqual((await get('/api/saved?ids=1,'+first.join(','))).map(m=>m.id),first);
  assert.equal((await get('/api/history?before=9999')).messages.at(-1).id,received[0].at(-1));
});
