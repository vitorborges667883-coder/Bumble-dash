const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
// Senha do painel DEV: defina ADMIN_PASS no Render (padrão: dev123 - troque!)
const ADMIN=process.env.ADMIN_PASS||'dev123',FILE=path.join(__dirname,'codes.json');
let CODES={};try{CODES=JSON.parse(fs.readFileSync(FILE))}catch{}
(process.env.PROMO||'').split(',').forEach(x=>{const[k,v]=x.split('=');if(k&&+v>0&&!CODES[k.trim().toUpperCase()])CODES[k.trim().toUpperCase()]={dia:+v,max:0,used:0,by:[]}});
const saveC=()=>{try{fs.writeFileSync(FILE,JSON.stringify(CODES))}catch{}};
const list=()=>Object.keys(CODES).map(c=>({c,d:CODES[c].dia,m:CODES[c].max,u:CODES[c].used}));
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:srv}),rooms={};let nid=1;
const mk=()=>Array.from({length:8},()=>Math.random()*5|0);
const send=(w,o)=>{if(w.readyState===1)w.send(JSON.stringify(o))};
const all=(R,o,ex)=>R.ps.forEach(w=>{if(w!==ex)send(w,o)});
const n=v=>Number(v)||0;
const count=()=>wss.clients.forEach(w=>send(w,{t:'cnt',n:wss.clients.size}));
function leave(ws){const R=ws.R;if(!R)return;ws.R=null;R.ps.delete(ws);all(R,{t:'del',id:ws.info.id});if(!R.ps.size)for(const k in rooms)if(rooms[k]===R)delete rooms[k]}
wss.on('connection',ws=>{
 ws.tries=0;ws.atries=0;ws.id=nid++;count();
 ws.on('message',d=>{let m;try{m=JSON.parse(d)}catch{return}
  if(m.t==='promo'){const c=String(m.code||'').trim().toUpperCase().slice(0,20),X=CODES[c],uid=String(m.uid||ws.id).slice(0,40);
   const r=o=>send(ws,{t:'promo',code:c,...o});
   if(++ws.tries>10||!X)return r({ok:0});if(X.by.includes(uid))return r({ok:0,why:'used'});if(X.max&&X.used>=X.max)return r({ok:0,why:'full'});
   X.used++;X.by.push(uid);saveC();return r({ok:1,dia:X.dia})}
  if(m.t==='adm'){if(++ws.atries>8||String(m.pass)!==ADMIN)return send(ws,{t:'adm',ok:0,op:m.op});
   let code;const cl=v=>String(v||'').trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,20);
   if(m.op==='add'){code=cl(m.code);const d=Math.min(Math.max(Math.floor(n(m.dia)),0),100000);if(code&&d>0&&Object.keys(CODES).length<500){const o=CODES[code]||{used:0,by:[]};CODES[code]={...o,dia:d,max:Math.max(0,Math.floor(n(m.max)))}}}
   else if(m.op==='del')delete CODES[cl(m.code)];
   else if(m.op==='sync')(Array.isArray(m.list)?m.list.slice(0,500):[]).forEach(x=>{const c=cl(x&&x.c);if(c&&!CODES[c]&&n(x.d)>0)CODES[c]={dia:Math.min(n(x.d),100000),max:Math.max(0,Math.floor(n(x.m))),used:0,by:[]}});
   saveC();return send(ws,{t:'adm',ok:1,op:m.op,code,codes:list()})}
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
