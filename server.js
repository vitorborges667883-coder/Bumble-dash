const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:srv}),rooms={};let nid=1;
const mk=()=>Array.from({length:8},()=>Math.random()*5|0);
const send=(w,o)=>{if(w.readyState===1)w.send(JSON.stringify(o))};
const all=(R,o,ex)=>R.ps.forEach(w=>{if(w!==ex)send(w,o)});
const n=v=>Number(v)||0;
wss.on('connection',ws=>{
 ws.on('message',d=>{let m;try{m=JSON.parse(d)}catch{return}
  if(m.t==='join'&&!ws.R){
   const code=String(m.room||'').slice(0,12).toUpperCase(),R=rooms[code]||(rooms[code]={seq:mk(),plats:[],ps:new Set()});
   if(R.ps.size>=12)return send(ws,{t:'full'});
   ws.R=R;ws.info={id:nid++,name:String(m.name||'Jogador').slice(0,14),skin:String(m.skin||'classic')};
   send(ws,{t:'hi',room:code,seq:R.seq,plats:R.plats,players:[...R.ps].map(w=>w.info)});
   all(R,{t:'add',...ws.info},ws);R.ps.add(ws);
  }else if(ws.R){const R=ws.R;
   if(m.t==='s')all(R,{t:'s',id:ws.info.id,x:n(m.x),y:n(m.y),z:n(m.z),f:n(m.f),st:String(m.st).slice(0,8)},ws);
   else if(m.t==='p'){const o={t:'p',row:n(m.row),col:n(m.col),ok:m.ok?1:0};R.plats.push(o);all(R,o,ws)}
   else if(m.t==='new'){R.seq=mk();R.plats=[];all(R,{t:'seq',seq:R.seq})}}
 });
 ws.on('close',()=>{const R=ws.R;if(!R)return;R.ps.delete(ws);all(R,{t:'del',id:ws.info.id});if(!R.ps.size)for(const k in rooms)if(rooms[k]===R)delete rooms[k]});
});
srv.listen(process.env.PORT||3000,()=>console.log('Bumble Dash online na porta '+(process.env.PORT||3000)));
