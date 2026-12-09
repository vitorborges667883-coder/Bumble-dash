const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const n=v=>Number(v)||0;
const MAPS=['plataforma','laserrun'];// ids dos mapas existentes (precisam existir também no index.html)
// Código que libera o painel DEV: o jogador digita ele no campo de CÓDIGO PROMOCIONAL. Padrão: STU10.
// Para trocar, crie a variável ADMIN_PASS no Render (Environment). O código NÃO fica escrito no index.html.
let AF=0,AT=0;const adLock=()=>{const t=Date.now();if(t-AT>60000){AF=0;AT=t}return AF>=20};
const ADMIN=process.env.ADMIN_PASS||'STU10',FILE=path.join(__dirname,'codes.json');
let CODES={};try{CODES=JSON.parse(fs.readFileSync(FILE))}catch{}
const VF=path.join(__dirname,'ver.json');let VER=[];try{VER=JSON.parse(fs.readFileSync(VF))}catch{}
const saveC=()=>{try{fs.writeFileSync(FILE,JSON.stringify(CODES));fs.writeFileSync(VF,JSON.stringify(VER))}catch{}};
const cl=v=>String(v||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,20);
const mkc=(k,v,max)=>({k:k==='skin'?'skin':'gem',v:k==='skin'?String(v).slice(0,30):Math.min(Math.max(Math.floor(n(v)),1),1000000),max:Math.max(0,Math.floor(n(max))),used:0,by:[]});
// arquivos extras para virar app (APK pelo PWABuilder): manifesto, service worker e ícones
const ICONS=require('./icons.js');
const STATIC={'/manifest.webmanifest':['application/manifest+json','manifest.webmanifest','no-cache'],'/sw.js':['text/javascript','sw.js','no-cache'],'/icon-192.png':['image/png',ICONS.i192,'public,max-age=86400'],'/icon-512.png':['image/png',ICONS.i512,'public,max-age=86400'],'/icon-maskable-512.png':['image/png',ICONS.m512,'public,max-age=86400']};
const srv=http.createServer((q,r)=>{
 const u=String(q.url||'/').split('?')[0];
 // para o APK abrir sem barra do navegador: cole o JSON do PWABuilder na variável ASSETLINKS no Render
 if(u==='/.well-known/assetlinks.json'&&process.env.ASSETLINKS){r.writeHead(200,{'Content-Type':'application/json'});return r.end(process.env.ASSETLINKS)}
 const st=STATIC[u];
 if(st){try{const d=Buffer.isBuffer(st[1])?st[1]:fs.readFileSync(path.join(__dirname,st[1]));r.writeHead(200,{'Content-Type':st[0],'Cache-Control':st[2]});return r.end(d)}catch{r.writeHead(404);return r.end()}}
 r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:srv}),rooms={};let nid=1;
const mk=()=>Array.from({length:8},()=>Math.random()*5|0);
const send=(w,o)=>{if(w.readyState===1)w.send(JSON.stringify(o))};
const all=(R,o,ex)=>R.ps.forEach(w=>{if(w!==ex)send(w,o)});
// "online" = conexão viva e com o jogo aberto na tela (aba/app em segundo plano conta como offline)
const live=()=>[...wss.clients].filter(w=>!w.hid);
const count=()=>{const n=live().length;wss.clients.forEach(w=>send(w,{t:'cnt',n}))};
const admins=()=>[...wss.clients].filter(w=>w.isAdm);
const names=()=>[...new Set(live().map(w=>w.nick).filter(Boolean))];
const pushAdm=()=>{const u={};for(const c in CODES)u[c]=CODES[c].used;admins().forEach(w=>{send(w,{t:'stat',u});send(w,{t:'who',names:names()})})};
const pushVer=()=>wss.clients.forEach(w=>send(w,{t:'ver',list:VER}));
const hostOf=R=>R.ps.values().next().value;// o líder é sempre quem entrou primeiro (se ele sai, o próximo da fila assume)
const roomInfo=R=>{const h=hostOf(R);all(R,{t:'room',code:R.code,n:R.ps.size,max:R.max,min:R.min,punch:R.punch,md3:R.md3,started:R.started,host:h?h.info.id:0,list:[...R.ps].map(w=>({id:w.info.id,name:w.info.name}))})};
// ---------- MD3 (melhor de 3): quem faz 2 vitórias primeiro ganha; se der empate após 3 rodadas, joga mais uma ----------
const lead=R=>{let top=0,ids=[];for(const k in R.W){const v=R.W[k];if(v>top){top=v;ids=[k]}else if(v===top&&top>0)ids.push(k)}return{top,ids}};
function endRound(R,w){if(!R.md3||R.rl||!R.started||!w||R.ps.size<2)return;R.rl=true;R.W[w.id]=(R.W[w.id]||0)+1;R.rd++;
 const L=lead(R),done=L.top>=2||(R.rd>=3&&L.ids.length===1);
 all(R,{t:'rnd',w:w.id,W:R.W,rd:R.rd,done,champ:done?Number(L.ids[0]):0});
 if(!done)setTimeout(()=>{if(!R.ps.size)return;R.seq=mk();R.plats=[];R.dead=new Set();R.last=null;R.rl=false;all(R,{t:'seq',seq:R.seq})},4500)}
// Laser Run: a rodada acaba quando sobra só 1 vivo (vence o sobrevivente; se morrerem juntos, vence quem morreu por último)
function chkLaser(R){if(!R.md3||R.map!=='laserrun'||R.rl||!R.started||R.ps.size<2)return;const A=[...R.ps].filter(w=>!R.dead.has(w.id));if(A.length<=1)endRound(R,A[0]||R.last||R.ps.values().next().value)}
function leave(ws){const R=ws.R;if(!R)return;ws.R=null;R.ps.delete(ws);all(R,{t:'del',id:ws.info.id});if(!R.ps.size){for(const k in rooms)if(rooms[k]===R)delete rooms[k]}else{R.dead.delete(ws.id);delete R.W[ws.id];roomInfo(R);chkLaser(R)}}
wss.on('connection',ws=>{
 ws.tries=0;ws.atries=0;ws.id=nid++;ws.alive=true;count();send(ws,{t:'ver',list:VER});
 ws.on('pong',()=>{ws.alive=true});
 ws.on('message',d=>{ws.alive=true;let m;try{m=JSON.parse(d)}catch{return}
  if(m.t==='vis'){ws.hid=!!m.h;count();return pushAdm()}
  if(m.t==='promo'){const c=cl(m.code),X=CODES[c],uid=String(m.uid||ws.id).slice(0,40);
   if(c&&c===cl(ADMIN)){ws.isAdm=true;send(ws,{t:'admok'});return pushAdm()}
   const r=o=>send(ws,{t:'promo',code:c,...o});
   if(++ws.tries>15||!X)return r({ok:0});if(X.by.includes(uid))return r({ok:0,why:'used'});if(X.max&&X.used>=X.max)return r({ok:0,why:'full'});
   X.used++;X.by.push(uid);saveC();pushAdm();return r({ok:1,k:X.k,v:X.v})}
  if(m.t==='name'){ws.nick=String(m.name||'').trim().slice(0,14);return pushAdm()}
  if(m.t==='adm'){if(++ws.atries>60||adLock()||cl(m.pass)!==cl(ADMIN)){AF++;send(ws,{t:'admno'});return}
   ws.isAdm=true;
   if(m.op==='ping'){send(ws,{t:'admok'});return pushAdm()}
   if(m.op==='grant'){const nk=String(m.nick||'').trim().toLowerCase(),act=m.act==='take'?'take':'give',gem=Math.min(Math.max(Math.floor(n(m.gem)),0),10000000),skin=String(m.skin||'').slice(0,30),punch=String(m.punch||'').slice(0,30);
    const T=nk?[...wss.clients].filter(w=>(w.nick||'').toLowerCase()===nk):[];
    T.forEach(w=>send(w,{t:'grant',act,gem,skin,punch}));return send(ws,{t:'gres',ok:T.length?1:0,nick:String(m.nick||'').trim().slice(0,14),act})}
   const vn=String(m.name||'').trim().slice(0,14),vi=VER.findIndex(x=>x.toLowerCase()===vn.toLowerCase());
   if(m.op==='addver'){if(vn&&vi<0&&VER.length<300)VER.push(vn)}
   else if(m.op==='delver'){if(vi>=0)VER.splice(vi,1)}
   else if(m.op==='add'){const c=cl(m.code);if(c&&c!==cl(ADMIN)&&Object.keys(CODES).length<500){const o=CODES[c];CODES[c]={...mkc(m.k,m.v,m.max),used:o?o.used:0,by:o?o.by:[]}}}
   else if(m.op==='del')delete CODES[cl(m.code)];
   else if(m.op==='sync')(Array.isArray(m.list)?m.list.slice(0,500):[]).forEach(x=>{const c=cl(x&&x.c);if(c&&!CODES[c])CODES[c]=mkc(x.k,x.v,x.max)}),(Array.isArray(m.ver)?m.ver.slice(0,300):[]).forEach(x=>{x=String(x).trim().slice(0,14);if(x&&!VER.some(y=>y.toLowerCase()===x.toLowerCase())&&VER.length<300)VER.push(x)});
   saveC();pushVer();return pushAdm()}
  if(m.t==='leave')return leave(ws);
  if((m.t==='join'||m.t==='create')&&!ws.R){
   let code,R;
   if(m.t==='create'){
    if(Object.keys(rooms).length>=500)return send(ws,{t:'full'});
    do code=String(Math.floor(Math.random()*1000000)).padStart(6,'0');while(rooms[code]);
    const mx=Math.min(Math.max(Math.floor(n(m.max))||32,1),32),mn=1;
    R=rooms[code]={code,seq:mk(),plats:[],ps:new Set(),ban:new Set(),max:mx,min:mn,map:MAPS.includes(m.map)?m.map:MAPS[0],started:false,punch:m.punch!==false,md3:m.md3===true,W:{},rd:0,rl:false,dead:new Set(),last:null};
   }else{
    code=String(m.room||'').replace(/\D/g,'').slice(0,6);R=rooms[code];
    if(!R)return send(ws,{t:'noroom'});if(R.ban.has(ws.id))return send(ws,{t:'banned'});
   }
   if(R.ps.size>=R.max)return send(ws,{t:'full'});
   ws.R=R;ws.info={id:ws.id,name:String(m.name||'Jogador').slice(0,14),skin:String(m.skin||'classic')};
   send(ws,{t:'hi',me:ws.id,room:code,seq:R.seq,plats:R.plats,players:[...R.ps].map(w=>w.info),max:R.max,min:R.min,map:R.map,punch:R.punch,md3:R.md3,W:R.W,rd:R.rd,started:R.started});
   all(R,{t:'add',...ws.info},ws);R.ps.add(ws);roomInfo(R);
  }else if(ws.R){const R=ws.R;
   if(m.t==='s')all(R,{t:'s',id:ws.info.id,x:n(m.x),y:n(m.y),z:n(m.z),f:n(m.f),st:String(m.st).slice(0,8),pu:m.pu?1:0,pk:String(m.pk||'').slice(0,12)},ws);
   else if(m.t==='start'){if(hostOf(R)===ws&&!R.started){R.started=true;roomInfo(R)}}
   else if(m.t==='kick'){if(hostOf(R)===ws){const T=[...R.ps].find(w=>w.id===n(m.id));if(T&&T!==ws){R.ban.add(T.id);send(T,{t:'kicked'});leave(T)}}}
   else if(m.t==='burn'){all(R,{t:'burn',id:ws.info.id,x:n(m.x),z:n(m.z)},ws);if(R.md3&&R.map==='laserrun'&&!R.rl&&R.started){R.dead.add(ws.id);R.last=ws;chkLaser(R)}}
   else if(m.t==='rwin'){if(R.map==='plataforma'&&!R.dead.has(ws.id))endRound(R,ws)}
   else if(m.t==='hit'){if(!R.punch)return;const now=Date.now();if(now-(ws.lh||0)<400)return;ws.lh=now;const T=[...R.ps].find(w=>w.id===n(m.to));if(T&&T!==ws)R.ps.forEach(w=>send(w,{t:'hit',from:ws.id,to:T.id}))}
   else if(m.t==='p'){const o={t:'p',row:n(m.row),col:n(m.col),ok:m.ok?1:0};R.plats.push(o);all(R,o,ws)}
   else if(m.t==='new'){R.seq=mk();R.plats=[];all(R,{t:'seq',seq:R.seq})}}
 });
 ws.on('close',()=>{leave(ws);count();pushAdm()});
});
// batimento: derruba conexões "fantasma" (celular bloqueado, sem internet, app fechado) para o online ser em tempo real
const HB=Number(process.env.HB_MS)||15000;
setInterval(()=>{wss.clients.forEach(w=>{if(w.alive===false)return w.terminate();w.alive=false;try{w.ping()}catch{}})},HB);
if(!process.env.ADMIN_PASS)console.log('Código DEV padrão: STU10 (defina ADMIN_PASS no Render para trocar)');
srv.listen(process.env.PORT||3000,()=>console.log('Bumble Dash online na porta '+(process.env.PORT||3000)));
