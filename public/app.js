'use strict';
const $ = selector => document.querySelector(selector);
const paths = {
  hash:'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
  bookmark:'M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z',
  bell:'M4 17h16c-1-2-2-3-2-8a6 6 0 0 0-12 0c0 5-1 6-2 8zM10 20q2 3 4 0',
  ringing:'M4 17h16c-1-2-2-3-2-8a6 6 0 0 0-12 0c0 5-1 6-2 8zM10 20q2 3 4 0M5 3 2 7M19 3l3 4',
  mute:'M2 2l20 20M6 6c0 8-1 9-2 11h13m1-5V9a6 6 0 0 0-8-6M10 20q2 3 4 0',
  down:'m6 9 6 6 6-6',arrow:'M12 3v18m-7-7 7 7 7-7',
  search:'M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0M16 16l5 5',
  x:'M5 5l14 14M5 19 19 5',menu:'M3 6h18M3 12h18M3 18h18',
  user:'M16 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0M4 21v-1a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v1',
  login:'M14 3h5q2 0 2 2v14q0 2-2 2h-5M3 12h12m-5-5 5 5-5 5',
  settings:'m9.6 2-.7 2.5L7 5.6l-2.5-.5-2.3 4 1.8 1.8v2.2l-1.8 1.8 2.3 4 2.5-.5 1.9 1.1.7 2.5h4.8l.7-2.5 1.9-1.1 2.5.5 2.3-4-1.8-1.8v-2.2l1.8-1.8-2.3-4-2.5.5-1.9-1.1-.7-2.5zM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
  volume:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 5q6 7 0 14',
  lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M7 10V7a5 5 0 1 1 10 0v3M12 14v3',
  crown:'M4 17 2 6l6 5 4-8 4 8 6-5-2 11zM5 20h14',
  chat:'M21 12a9 9 0 1 0-17 4L3 21l5-1a9 9 0 0 0 13-8zM8 10h8M8 14h5',
  eye:'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  hidden:'M3 3l18 18M9 5q8-2 13 7l-3 4M6 7l-4 5q6 10 14 7',
  copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2M4 15H3V3h12v1',
  trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7M14 10v7',
  send:'M3 3l19 9-19 9 3-9zM6 12h16'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="'+(name==='crown'?'currentColor':'none')+'"><path d="'+paths[name]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const scroll=$('#timeline'), list=$('#list'), search=$('#search'), box=$('textarea');
const show=(s,visible)=>$(s).hidden=!visible;
let notice;
function toast(text) {
  clearTimeout(notice);
  $('#toast').textContent=text;
  show('#toast',true);
  notice=setTimeout(()=>show('#toast',false),3000);
}
function get(key,fallback) {try{return JSON.parse(localStorage.getItem(key)) ?? fallback}catch{return fallback}}
function put(key,val) {try{localStorage.setItem(key,JSON.stringify(val))}catch{toast('Não foi possível salvar a preferência.')}}
async function api(path,body) {
  let r;
  try {
    r=await fetch('/api/'+path,{signal:AbortSignal.timeout(16000),...(body?{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    }:{})});
  } catch {throw new Error('Falha de conexão. Tente de novo.')}
  const data=await r.json().catch(()=>({error:'Servidor indisponível.'}));
  if (!r.ok) {
    if (r.status===401 && path!=='login') setAdmin(false);
    throw new Error(data.error);
  }
  return data;
}

// The first interaction unlocks audio on browsers with autoplay restrictions.
let ctx, audioBuffer, muted=get('muted',false), volume=get('volume',80);
const sound=$('#sound');
function updateSound() {
  const on=!muted && ctx?.state==='running';
  const label=on?'Som ativo':muted?'Sem som':'Ativar som';
  sound.innerHTML=icon(on?'ringing':muted?'mute':'bell')+'<span>'+label+'</span>';
  sound.title=on?'Silenciar notificações':'Ativar som';
  sound.setAttribute('aria-label',sound.title);
  sound.setAttribute('aria-pressed',String(on));
  sound.classList.toggle('muted',muted);
}
function enable() {
  if(!window.AudioContext) return toast('Este navegador não suporta áudio.');
  if(!ctx) {
    ctx=new AudioContext();
    ctx.onstatechange=updateSound;
  }
  const resumed=ctx.state!=='running' ? ctx.resume().catch(updateSound) : Promise.resolve();
  if(!audioBuffer) audioBuffer=fetch('/ping.wav').then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).catch(()=>{
    audioBuffer=null;toast('Falha ao carregar o alerta.');
  });
  updateSound();
  return resumed;
}
async function ping(test=false) {
  if(!test && muted) return;
  if(!test && (!ctx || ctx.state==='suspended') && !navigator.userActivation?.hasBeenActive) return;
  await enable();
  const buffer=await audioBuffer;
  if(!buffer || ctx.state!=='running' || (!test && muted)) return;
  const source=ctx.createBufferSource(), gain=ctx.createGain();
  gain.gain.value=volume/100;
  source.buffer=buffer;
  source.connect(gain).connect(ctx.destination);
  source.start();
}
sound.onclick=()=>{
  muted=!muted && ctx?.state==='running';
  put('muted',muted);
  if(!muted) ping(true);
  updateSound();
};
for(const event of ['click','keydown']) document.addEventListener(event,e=>{
  if(!muted && !sound.contains(e.target) && ctx?.state!=='running') enable();
},true);
if(!muted) enable();
updateSound();
$('#volume').value=volume;
$('#pct').textContent=volume+'%';
$('#volume').oninput=e=>{
  volume=Number(e.target.value);
  $('#pct').textContent=volume+'%';
  put('volume',volume);
};
$('#preview').onclick=()=>ping(true);

let admin=false, savedOnly=false, more=false, messages=[], savedRows=[], ready=false, unseen=0;
let saved=new Set(get('saved',[]));
const dateLabel=date=>{
  const today=new Date(),yesterday=new Date();
  yesterday.setDate(today.getDate()-1);
  if(date.toDateString()===today.toDateString()) return 'Hoje';
  if(date.toDateString()===yesterday.toDateString()) return 'Ontem';
  return date.toLocaleDateString('pt-BR',{dateStyle:'long'});
};
function action(name,title,cb) {
  const btn=document.createElement('button');
  btn.className='icon';
  btn.title=title;
  btn.setAttribute('aria-label',title);
  btn.innerHTML=icon(name);
  btn.onclick=cb;
  return btn;
}
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function append(m) {
  const date=new Date(m.created), day=dateLabel(date);
  if (list.lastElementChild?.dataset.day!==day) {
    const line=document.createElement('div');
    line.className='day';
    line.textContent=day;
    list.append(line);
  }
  const el=document.createElement('article');
  el.dataset.day=day;
  el.innerHTML='<img class="avatar" src="/avatar.svg" alt=""><div class="text"><div class="meta"><strong>dada</strong>'+icon('crown')+'<time></time></div><p dir="auto"></p></div><div class="actions"></div>';
  const time=el.querySelector('time');
  time.dateTime=m.created;
  time.title=date.toLocaleString('pt-BR');
  time.textContent=date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  el.querySelector('p').textContent=m.body;
  const actions=el.querySelector('.actions');
  const mark=action('bookmark',saved.has(m.id)?'Remover das salvas':'Salvar mensagem',()=>{
    if (saved.delete(m.id)) {savedRows=savedRows.filter(row=>row.id!==m.id);toast('Removida das salvas.')}
    else {
      if(saved.size>=200) return toast('Limite de 200 mensagens salvas.');
      saved.add(m.id);toast('Mensagem salva neste navegador.');
    }
    put('saved',[...saved]);
    render();
  });
  mark.classList.toggle('marked',saved.has(m.id));
  actions.append(mark,action('copy','Copiar mensagem',async()=>{
    try{await navigator.clipboard.writeText(m.body);toast('Mensagem copiada.')}catch{toast('Não foi possível copiar.')}
  }));
  if(admin) actions.append(action('trash','Apagar mensagem',()=>{
    $('#confirm').showModal();
    $('#remove').onclick=async()=>{
      $('#confirm').close();
      try{await api('delete',{id:m.id})}catch(e){toast(e.message)}
    };
  }));
  list.append(el);
}
function render() {
  const top=scroll.scrollTop;
  const query=normalize(search.value.trim());
  const items=(savedOnly?savedRows:messages).filter(m=>normalize(m.body).includes(query));
  $('#amount').textContent=saved.size || '';
  show('#banner',!savedOnly && !query && !more);
  show('#more',more && !savedOnly);
  list.replaceChildren();
  items.forEach(append);
  show('#empty',ready && !items.length);
  $('#empty strong').textContent=query?'Nenhum resultado':savedOnly?'Nenhuma mensagem salva':'Ainda não há mensagens';
  $('#empty p').textContent=query?'Tente procurar por outra palavra.':savedOnly?'Use o marcador na mensagem para salvá-la aqui.':'Os avisos do dada vão aparecer aqui.';
  scroll.scrollTop=top;
}
function bottom(){scroll.scrollTop=scroll.scrollHeight;show('#jump',false)}
function title(){document.title=(unseen?'('+unseen+') ':'')+(savedOnly?'Salvas':'geral')+' • Chat do dada'}
function menu(open){
  document.body.classList.toggle('open',open);
  show('#shade',open);
  $('main').inert=open;
}
$('#shade').onclick=$('#closeMenu').onclick=()=>menu(false);
$('#menu').onclick=()=>menu(true);
$('#channels').onclick=()=>{
  const open=$('#links').hidden;
  show('#links',open);
  $('#channels').setAttribute('aria-expanded',String(open));
};
async function switchTo(saves) {
  menu(false);
  search.value='';
  find(false);
  savedOnly=saves;
  for (const btn of [$('#general'),$('#saved')]){
    const current=(btn.id==='saved')===saves;
    btn.classList.toggle('active',current);
    if(current) btn.setAttribute('aria-current','page');
    else btn.removeAttribute('aria-current');
  }
  $('#symbol').innerHTML=icon(saves?'bookmark':'hash');
  $('#title').textContent=saves?'Salvas':'geral';
  title();
  savedRows=messages.filter(m=>saved.has(m.id));
  render();
  if(saves && saved.size) {
    try{
      savedRows=(await api('saved?ids='+[...saved].join(','))).filter(m=>saved.has(m.id));
      render();
    }catch(e){toast(e.message)}
  }
  if(!savedOnly) bottom(); else scroll.scrollTop=0;
}
$('#general').onclick=()=>switchTo(false);
$('#saved').onclick=()=>switchTo(true);
$('#jump').onclick=()=>switchTo(false);
scroll.onscroll=()=>{if(!savedOnly && !search.value && nearBottom()) show('#jump',false)};
function nearBottom(){return scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<64}
$('#more').onclick=async()=>{
  $('#more').disabled=true;
  try{
    const page=await api('history?before='+messages[0].id);
    const oldHeight=scroll.scrollHeight;
    messages=page.messages.concat(messages);
    more=page.more;
    render();
    scroll.scrollTop+=scroll.scrollHeight-oldHeight;
  }catch(e){toast(e.message)}
  finally{$('#more').disabled=false}
};
function find(active) {
  $('header').classList.toggle('searching',active);
  $('#find').innerHTML=icon(active?'x':'search');
  if(active) search.focus();
  else {search.value='';render()}
}
$('#find').onclick=()=>find(!$('header').classList.contains('searching'));
search.oninput=()=>{render();scroll.scrollTop=0};
document.onkeydown=e=>{
  if($('dialog[open]')) return;
  if(e.key==='Escape') {menu(false);find(false);search.blur()}
  if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k'){e.preventDefault();menu(false);find(true)}
};

function setAdmin(value) {
  admin=value;
  $('#identity').textContent=value?'dada':'Visitante';
  $('#role').textContent=value?'Administrador':'Somente leitura';
  $('#account').textContent=value?'Sair da conta':'Entrar como dada';
  show('.person i',!value);
  show('.person img',value);
  show('#locked',!value);
  show('#composer',value);
  render();
}
$('#config').onclick=()=>{menu(false);$('#prefs').showModal()};
$('#enter').onclick=()=>{
  $('#auth').reset();
  $('#password').type='password';
  $('#eye').innerHTML=icon('eye');
  $('#error').textContent='';
  $('#login').showModal();
  $('#password').focus();
};
$('#eye').onclick=()=>{
  const hidden=$('#password').type==='password';
  $('#password').type=hidden?'text':'password';
  $('#eye').innerHTML=icon(hidden?'hidden':'eye');
  $('#eye').setAttribute('aria-label',hidden?'Ocultar senha':'Mostrar senha');
};
document.querySelectorAll('.close').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
$('#login').onclose=()=>$('#auth').reset();
$('#auth').onsubmit=async e=>{
  e.preventDefault();
  const btn=$('#auth .primary');
  btn.disabled=true;
  try {
    await api('login',{password:$('#password').value});
    $('#login').close();
    setAdmin(true);
    switchTo(false);
    box.focus();
  }catch(e){$('#error').textContent=e.message;$('#password').select()}
  finally{btn.disabled=false}
};
$('#account').onclick=async()=>{
  if(!admin){$('#prefs').close();return $('#enter').click()}
  try {await api('logout',{}); setAdmin(false); box.value='';box.oninput();$('#prefs').close()}
  catch(e){$('#prefs').close();toast(e.message)}
};
let pending;
box.oninput=()=>{
  box.style.height='auto';
  box.style.height=box.scrollHeight+'px';
  $('#length').textContent=box.value.length>=1800?2000-box.value.length:'';
};
box.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#composer').requestSubmit()}
};
$('#composer').onsubmit=async e=>{
  e.preventDefault();
  const text=box.value.trim();
  if (!text || box.readOnly) return;
  if(pending?.text!==text) pending={text,token:crypto.randomUUID()};
  box.readOnly=true;
  $('#composer button').disabled=true;
  try {
    if(savedOnly || search.value) switchTo(false);
    await api('messages',pending);
    pending=null;box.value='';box.oninput();bottom();
  }catch(e){toast(e.message)}
  finally{box.readOnly=false;$('#composer button').disabled=false;if(admin) box.focus()}
};

let lastId=0,live;
function notification() {
  ping();
  if(document.hidden){unseen++;title()}
}
function connect() {
  live?.close();
  live=new EventSource('/api/live');
  live.addEventListener('initial',event=>{
    const data=JSON.parse(event.data);
    const follow=!ready || nearBottom();
    const missed=ready?data.messages.filter(m=>m.id>lastId):[];
    messages=data.messages;
    more=data.more;
    lastId=Math.max(lastId,messages.at(-1)?.id||0);
    ready=true;
    setAdmin(data.admin);
    document.body.classList.add('connected');
    if(savedOnly) switchTo(true);
    else if(follow && !search.value) bottom();
    if(missed.length) notification();
  });
  live.addEventListener('presence',event=>$('#status').textContent=event.data+' online');
  live.onmessage=event=>{
    const m=JSON.parse(event.data);
    if (m.id<=lastId) return;
    lastId=m.id;
    const follow=nearBottom() && !savedOnly && !search.value;
    messages.push(m);
    if(!savedOnly && !search.value){show('#empty',false);append(m)}
    else render();
    if(follow) bottom();else show('#jump',true);
    notification();
  };
  live.addEventListener('removed',event=>{
    const id=Number(event.data);
    messages=messages.filter(m=>m.id!==id);
    savedRows=savedRows.filter(m=>m.id!==id);
    if(saved.delete(id)) put('saved',[...saved]);
    render();
  });
  live.onerror=()=>{
    document.body.classList.remove('connected');
    $('#status').textContent='Reconectando';
    if(live.readyState===EventSource.CLOSED) setTimeout(connect,3500);
  };
}
document.addEventListener('visibilitychange',async()=>{
  if(document.hidden) return;
  unseen=0;title();
  try {
    const state=await api('session');
    if(admin!==state.admin) setAdmin(state.admin);
  }catch{}
});
window.addEventListener('pageshow',e=>{if(e.persisted) connect()});
connect();
