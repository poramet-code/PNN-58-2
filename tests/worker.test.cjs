const test=require('node:test'), assert=require('node:assert/strict');
const {createEmulator}=require('./emulator.cjs');
const rel=require('../src/release.json');
const fs=require('node:fs');
test('native Worker routing and branding permissions/cache/version',async t=>{
 const worker=(await import('../src/worker.js')).default;
 const e=createEmulator();e.run('setupSystem()');
 const token=e.call('login',{username:'admin',password:'test-only-password-123'}).data.token;
 const env={GAS_WEB_APP_URL:'https://script.google.com/macros/s/TEST/exec',GAS_API_KEY:e.props.get('API_KEY'),ASSETS:{fetch:async()=>new Response('static')}};
 const original=global.fetch, originalCaches=global.caches;
 t.after(()=>{global.fetch=original;if(originalCaches===undefined)delete global.caches;else global.caches=originalCaches;});
 let upstreamCount=0;
 global.fetch=async(_,o)=>{upstreamCount++;return {ok:true,json:async()=>JSON.parse(e.context.doPost({postData:{contents:o.body}}).text)};};
 const replies=new Map(), pending=[];
 global.caches={default:{match:async r=>replies.get(r.url)?.clone(),put:async(r,v)=>{replies.set(r.url,v.clone());}}};
 const get=path=>worker.fetch(new Request('https://test.example'+path),env,{waitUntil:p=>pending.push(p)});
 const post=(path,command,data={},headers={})=>worker.fetch(new Request('https://test.example'+path,{method:'POST',headers:{'Content-Type':'application/json','X-PNN-Client':'5',...headers},body:JSON.stringify({action:'pnn5',version:rel.version,build:rel.build,command,data})}),env,{waitUntil:p=>pending.push(p)});
 assert.equal(await (await get('/index.html')).text(),'static');
 assert.equal((await get('/api/missing')).status,404);
 assert.equal((await get('/api/health')).status,200);
 assert.equal((await post('/api/bootstrap','getActiveEvent')).status,200);
 assert.equal((await post('/api/bootstrap','getDashboard')).status,404);
 assert.equal((await post('/api/admin','sessionInfo')).status,401);
 assert.equal((await post('/api/login','login',{}, {Origin:'https://evil.example'})).status,403);
 assert.equal((await post('/api','getBrandImage')).status,404);
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
 const upload=()=>e.call('uploadImage',{mime:'image/png',base64:png},token).data.ref;
 const refs={logo:upload(),cover:upload(),background:upload()};
 assert.equal(e.call('saveSettings',refs,token).success,true);
 for(const [slot,ref] of Object.entries(refs)){
  const link='/media/'+slot+'?v='+ref.slice(4), first=await get(link);
  assert.equal(first.status,200);assert.equal(first.headers.get('Content-Type'),'image/png');
  assert.equal(Buffer.from(await first.arrayBuffer()).toString('base64'),png);
  await Promise.all(pending);const count=upstreamCount;
  assert.equal((await get(link)).status,200);assert.equal(upstreamCount,count);
  assert.equal((await get('/media/'+slot+'?v=wrong')).status,404);
 }
 const old=refs.logo,newLogo=upload();
 assert.equal(e.call('saveSettings',{logo:newLogo},token).success,true);
 assert.equal(e.call('getBrandImage',{slot:'logo',version:old.slice(4)}).success,false);
 assert.equal((await get('/media/logo?v='+newLogo.slice(4))).status,200);
 assert.equal(e.call('saveSettings',{logo:'img:missing'},token).success,false);
 assert.equal(e.call('getSettings',{},token).data.logo,newLogo);
 assert.equal(e.call('saveSettings',{logo:'',cover:'',background:''},token).success,true);
 for(const slot of Object.keys(refs))assert.equal(e.call('getSettings',{},token).data[slot],'');
 const priv=e.call('uploadImage',{mime:'image/png',base64:png,private:true},token).data.ref;
 assert.equal(e.call('saveSettings',{logo:priv},token).success,false);
 assert.equal((await get('/media/logo?v='+priv.slice(4))).status,404);
});
test('wrangler configuration and source syntax',()=>{
 const config=JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));
 assert.equal(config.main,'src/worker.js');assert.equal(config.assets.directory,'./public');
 assert.ok(config.assets.run_worker_first.includes('/api/*'));assert.ok(config.assets.run_worker_first.includes('/media/*'));
 for(const name of ['Code.gs','Attendance.gs','Admin.gs'])new (require('node:vm').Script)(fs.readFileSync('google-apps-script/'+name,'utf8'));
 for(const name of fs.readdirSync('public/js'))new (require('node:vm').Script)(fs.readFileSync('public/js/'+name,'utf8'));
});

test('vendored browser scrypt proof is identical to previous server algorithm',async()=>{
 const vm=require('node:vm'),crypto=require('node:crypto');
 const c=vm.createContext({Uint8Array,Uint32Array,Int32Array,ArrayBuffer,Promise,setTimeout,clearTimeout,setImmediate});
 vm.runInContext(fs.readFileSync('public/js/scrypt.js','utf8'),c);
 const password='test-only-ภาษาไทย-123';
 const proof=await c.scrypt.scrypt(Buffer.from(password),Buffer.from('PNN/v3/password'),32768,8,3,32);
 assert.equal(Buffer.from(proof).toString('hex'),crypto.scryptSync(password,'PNN/v3/password',32,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('hex'));
});
