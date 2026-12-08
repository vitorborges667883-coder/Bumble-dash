const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const n=v=>Number(v)||0;
// Senha interna do painel DEV (se mudar no Render, mude também no index.html)
const ADMIN=process.env.ADMIN_PASS||'dev123',FILE=path.join(__dirname,'codes.json');
let CODES={};try{CODES=JSON.parse(fs.readFileSync(FILE))}catch{}
const saveC=()=>{try{fs.writeFileSync(FILE,JSON.stringify(CODES))}catch{}};
const cl=v=>String(v||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,20);
const mkc=(k,v,max)=>({k:k==='skin'?'skin':'gem',v:k==='skin'?String(v).slice(0,30):Math.min(Math.max(Math.floor(n(v)),1),1000000),max:Math.max(0,Math.floor(n(max))),used:0,by:[]});
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:srv}),rooms={};let nid=1;
const mk=()=>Array.from({length:8},()=>Math.random()*5|0);
const send=(w,o)=>{if(w.readyState===1)w.send(JSON.stringify(o))};
const all=(R,o,ex)=>R.ps.forEach(w=>{if(w!==ex)send(w,o)});
const count=()=>wss.clients.forEach(w=>send(w,{t:'cnt',n:wss.clients.size}));
function leave(ws){const R=ws.R;if(!R)return;ws.R=null;R.ps.delete(ws);all(R,{t:'del',id:ws.info.id});if(!R.ps.size)for(const k in rooms)if(rooms[k]===R)delete rooms[k]}
wss.on('connection',ws=>{
 ws.tries=0;ws.atries=0;ws.id=nid++;count();
 ws.on('message',d=>{let m;try{m=JSON.parse(d)}catch{return}
  if(m.t==='promo'){const c=cl(m.code),X=CODES[c],uid=String(m.uid||ws.id).slice(0,40);
   const r=o=>send(ws,{t:'promo',code:c,...o});
   if(++ws.tries>15||!X)return r({ok:0});if(X.by.includes(uid))return r({ok:0,why:'used'});if(X.max&&X.used>=X.max)return r({ok:0,why:'full'});
   X.used++;X.by.push(uid);saveC();return r({ok:1,k:X.k,v:X.v})}
  if(m.t==='adm'){if(++ws.atries>60||String(m.pass)!==ADMIN)return;
   if(m.op==='add'){const c=cl(m.code);if(c&&Object.keys(CODES).length<500){const o=CODES[c];CODES[c]={...mkc(m.k,m.v,m.max),used:o?o.used:0,by:o?o.by:[]}}}
   else if(m.op==='del')delete CODES[cl(m.code)];
   else if(m.op==='sync')(Array.isArray(m.list)?m.list.slice(0,500):[]).forEach(x=>{const c=cl(x&&x.c);if(c&&!CODES[c])CODES[c]=mkc(x.k,x.v,x.max)});
   return saveC()}
  if(m.t==='leave')return leave(ws);
  if(m.t==='join'&&!ws.R){
   const code=String(m.room||'').slice(0,12).toUpperCase(),R=rooms[code]||(rooms[code]={seq:mk(),plats:[],ps:new Set()});
   if(R.ps.size>=12)return send(ws,{t:'full'});
   ws.R=R;ws.info={id:ws.id,name:String(m.name||'Jogador').slice(0,14),skin:String(m.skin||'classic')};
   send(ws,{t:'hi',room:code,seq:R.seq,plats:R.plats,players:[...R.ps].map(w=>w.info)});
   all(R,{t:'add',...ws.info},ws);R.ps.add(ws);
  }else if(ws.R){const R=ws.R;
   if(m.t==='s')all(R,{t:'s',id:ws.info.id,x:n(m.x),y:n(m.y),z:n(m.z),f:n(m.f),st:String(m.st).slice(0,8)},ws);
   else if(m.t==='p'){const o={t:'p',row:n(m.row),col:n(m.col),ok:m.ok?1:0};R.plats.push(o);all(R,o,ws)}
   else if(m.t==='new'){R.seq=mk();R.plats=[];all(R,{t:'seq',seq:R.seq})}}
 });
 ws.on('close',()=>{leave(ws);count()});
});
srv.listen(process.env.PORT||3000,()=>console.log('Bumble Dash online na porta '+(process.env.PORT||3000)));
