// Node test adapter only. Production uses native Request/Response in Cloudflare.
async function handler(event){
 const worker=(await import('../src/worker.js')).default;
 const method=event.httpMethod||'POST';
 const headers=new Headers(event.headers||{});
 if(method==='POST'&&!headers.has('Content-Type'))headers.set('Content-Type','application/json');
 // Match the local browser's origin in integration tests.
 const origin=headers.get('origin')||'https://test.example';
 let body=event.body;
 if(method==='POST'){
  try{
   const b=JSON.parse(body),d=b.data||{};const derive=v=>require('node:crypto').scryptSync(v,'PNN/v3/password',32,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('hex');
   if(!event.realBrowser&&['login','saveAdmin','changePassword'].includes(b.command)&&!d.proof){
    if(b.command==='changePassword'&&d.oldPassword)d.oldProof=derive(d.oldPassword);
    const value=b.command==='changePassword'?d.newPassword:d.password;
    if(value)d.proof=derive(value);b.data=d;body=JSON.stringify(b);
   }
  }catch{}
 }
 const req=new Request(origin+(event.path||'/api'),{method,headers,...(method==='POST'?{body}: {})});
 const r=await worker.fetch(req,{GAS_WEB_APP_URL:process.env.GAS_WEB_APP_URL,GAS_API_KEY:process.env.GAS_API_KEY,ASSETS:{fetch:async()=>new Response('missing',{status:404})}},{waitUntil(){}});
 const h=Object.fromEntries(r.headers);
 if(r.headers.has('set-cookie'))h['Set-Cookie']=r.headers.get('set-cookie');
 return {statusCode:r.status,headers:h,body:r.headers.get('content-type')?.startsWith('image/')?Buffer.from(await r.arrayBuffer()):await r.text()};
}
module.exports={handler};
