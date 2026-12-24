const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createEmulator}=require('./emulator.cjs');
const rel=require('../src/release.json');
test('compiled Worker in Miniflare/workerd: actual asset routing, API routing, redirects, login, cookies',async()=>{
 const {Miniflare}=require('miniflare');
 const e=createEmulator();e.run('setupSystem()');
 const cfg=JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));
 const m=new Miniflare({
  modules:true,scriptPath:'.wrangler-dry-run/worker.js',
  compatibilityDate:cfg.compatibility_date,compatibilityFlags:cfg.compatibility_flags,
  assets:{directory:cfg.assets.directory,binding:cfg.assets.binding,routerConfig:{has_user_worker:true,static_routing:{user_worker:cfg.assets.run_worker_first}},assetConfig:{html_handling:cfg.assets.html_handling,not_found_handling:cfg.assets.not_found_handling}},
  bindings:{GAS_WEB_APP_URL:'https://script.google.com/macros/s/TEST/exec',GAS_API_KEY:e.props.get('API_KEY')},
  outboundService:async request=>{
    assert.equal(new URL(request.url).hostname,'script.google.com');
    return new Response(e.context.doPost({postData:{contents:await request.text()}}).text,{headers:{'Content-Type':'application/json'}});
  }
 });
 try{
  for(const path of ['/','/admin','/list','/live']){
   const r=await m.dispatchFetch('http://local.test'+path);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);
  }
  const redirect=await m.dispatchFetch('http://local.test/admin.html',{redirect:'manual'});assert.equal(redirect.status,307);assert.equal(redirect.headers.get('location'),'/admin');
  const unknown=await m.dispatchFetch('http://local.test/api/unknown');assert.equal(unknown.status,404);assert.equal((await unknown.json()).errorCode,'NOT_FOUND');
  const health=await m.dispatchFetch('http://local.test/api/health');assert.equal(health.status,200);assert.equal((await health.json()).data.systemReady,true);
  const call=(route,command,data={},cookie='')=>m.dispatchFetch('http://local.test/api/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-PNN-Client':'5',cookie},body:JSON.stringify({action:'pnn5',version:rel.version,build:rel.build,command,data})});
  const password='test-only-password-123';
  const proof=require('node:crypto').scryptSync(password,'PNN/v3/password',32,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('hex');
  assert.equal((await call('login','login',{username:'admin',password})).status,400);
  const login=await call('login','login',{username:'admin',password,proof});
  assert.equal(login.status,200,await login.clone().text());
  const cookie=login.headers.get('set-cookie');assert.match(cookie,/HttpOnly; SameSite=Strict/);
  assert.equal((await login.json()).data.token,'signed-in');
  const auth=await call('admin','sessionInfo',{},cookie);assert.equal(auth.status,200);
  const publicPage=await call('bootstrap','getActiveEvent');assert.equal(publicPage.status,200);
  const missingImage=await m.dispatchFetch('http://local.test/media/logo?v=missing');assert.equal(missingImage.status,404);
  assert.equal((await call('admin','logout',{},cookie)).status,200);
  assert.equal((await call('admin','sessionInfo',{},cookie)).status,401);
 }finally{await m.dispose();}
});
