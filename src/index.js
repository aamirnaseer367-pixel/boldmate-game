export class GameRoom{
 constructor(state,env){this.state=state;this.env=env;this.sessions=new Map()}
 async fetch(req){
  if(req.headers.get("Upgrade")!=="websocket")return new Response("websocket only",{status:426});
  let pair=new WebSocketPair(),client=pair[0],server=pair[1];
  this.state.acceptWebSocket(server);
  let name=new URL(req.url).searchParams.get("name")||"Guest";
  this.sessions.set(server,name);
  server.send(JSON.stringify({type:"welcome",name}));
  this.broadcast();
  return new Response(null,{status:101,webSocket:client});
 }
 async webSocketMessage(ws,msg){
  let name=this.sessions.get(ws)||"Guest",text=msg;
  try{let d=JSON.parse(msg);text=d.text||msg;if(d.name){name=d.name;this.sessions.set(ws,name)}}catch(e){}
  for(let s of this.sessions.keys()){try{s.send(JSON.stringify({type:"chat",name,text}))}catch(e){}}
  this.broadcast();
 }
 async webSocketClose(ws){this.sessions.delete(ws);this.broadcast()}
 async webSocketError(ws){this.sessions.delete(ws);this.broadcast()}
 broadcast(){
  let players=[...this.sessions.values()];
  for(let s of this.sessions.keys()){try{s.send(JSON.stringify({type:"players",players}))}catch(e){}}
 }
}
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type"};
export default{
 async fetch(req,env){
  let url=new URL(req.url);
  if(req.method==="OPTIONS")return new Response(null,{headers:cors});
  if(url.pathname==="/zai"&&req.method==="POST"){
   let b=await req.json(),models=["glm-4.5-flash","glm-4.7-flash","glm-4.6v-flash"],last=null;
   for(let model of models){
    let r=await fetch("https://api.z.ai/api/paas/v4/chat/completions",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+b.key},body:JSON.stringify({model,messages:[{role:"system",content:"آپ اردو میں جواب دیں۔ بندہ Roman Urdu میں سوال کرے تب بھی جواب اردو میں دیں، صرف تب Roman Urdu میں دیں جب بندہ خود کہے۔ آپ کہہ کر بات کریں، تم نہ کہیں۔ ایک سیر تقریباً 933 گرام ہے، ایک تولہ تقریباً 11.66 گرام ہے۔"},{role:"user",content:b.question}]})});
    let d=await r.json();last=d;
    if(d.choices)return Response.json(d,{headers:cors});
   }
   return Response.json(last,{headers:cors});
  }
  if(url.pathname.startsWith("/room/")){
   let id=env.ROOMS.idFromName(url.pathname.split("/")[2]||"main");
   return env.ROOMS.get(id).fetch(req);
  }
  return new Response("Boldmate Game Server OK",{headers:cors});
 }
};
