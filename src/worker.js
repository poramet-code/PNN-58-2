/** PNN Attendance 5.0 — native Cloudflare Worker, no hosting-specific adapters. */
import { Buffer } from 'node:buffer';
import release from './release.json' with { type: 'json' };
const {version, build, gas} = release;
export const ACTIONS = new Set(
  'health getDisplay revokeAdmin getActiveEvent getAttendees getStudentById saveAttendance getImage login sessionInfo logout changePassword getDashboard getEvents getStudents getDepartments getReport getLiveRoster getAuditLogs getSettings getAnnouncements getPrivateImage saveEvent copyEvent selectEvent openEvent closeEvent archiveEvent saveStudent importStudents bulkStudents saveDepartment updateAttendanceStatus saveAnnouncement uploadImage saveSettings diagnostics createBackup getAdmins saveAdmin getBrandImage'.split(' ')
);
const PATH_ACTION = {bootstrap:'getActiveEvent', health:'health', login:'login', checkin:'saveAttendance', live:'getDisplay', list:'getAttendees', lookup:'getStudentById'};
const STATUS = {AUTH:401, FORBIDDEN:403, NOT_FOUND:404, RATE_LIMIT:429, CONFLICT:409, VERSION:409, SCHEMA:503, NOT_CONFIGURED:503, CONFIG:503, INTEGRITY:503, INTERNAL:500, BUSY:503};
const MAX_BODY = 1_000_000;
const cookieName = '__Host-pnn5';
const common = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
function json(status, data, cookie) {
  const headers = new Headers(common);
  if (cookie !== undefined) headers.set('Set-Cookie',cookieName+'='+cookie+'; Path=/; Max-Age='+(cookie?21600:0)+'; Secure; HttpOnly; SameSite=Strict');
  return new Response(JSON.stringify(data), {status, headers});
}
function err(status, errorCode, message) {
  return json(status,{success:false,data:null,error:{code:errorCode,message},message,errorCode,proxyVersion:version,timestamp:new Date().toISOString()});
}
function sameOrigin(request, url) {
  const origin = request.headers.get('Origin');
  const site = request.headers.get('Sec-Fetch-Site');
  return (!origin || origin===url.origin) && (!site || site==='same-origin' || site==='none');
}
async function readJson(request) {
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length>MAX_BODY) throw new RangeError();
  if (!request.body) throw new SyntaxError();
  const reader=request.body.getReader();
  let size=0, chunks=[];
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>MAX_BODY){await reader.cancel();throw new RangeError();}
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
function gasUrl(env) {
  const u=new URL(env.GAS_WEB_APP_URL);
  if(u.protocol!=='https:'||u.hostname!=='script.google.com'||u.port||u.username||u.password||u.search||u.hash||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname))throw Error('config');
  return u;
}
function credentials(action,input) {
  // Browser computes the same scrypt proof as release 4.0. It is a credential:
  // validate its shape, transport only over HTTPS, never log or persist it.
  // GAS applies a distinct per-account random salt and secret HMAC pepper.
  const data={...input};
  const proofOk=(v)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
  if(action==='login'||(action==='saveAdmin'&&data.password)||action==='changePassword'){
    if(!proofOk(data.proof)||(action==='changePassword'&&!proofOk(data.oldProof)))return null;
    if(action!=='changePassword')delete data.oldProof;
  }else{delete data.proof;delete data.oldProof;}
  return data;
}
async function upstream(request, env, action, data, token='') {
  let url;

if (!env.GAS_API_KEY) {
    return {
        response: err(503, 'MISSING_API_KEY',
            'Worker ไม่พบค่า GAS_API_KEY')
    };
}

if (!env.GAS_WEB_APP_URL) {
    return {
        response: err(503, 'MISSING_GAS_URL',
            'Worker ไม่พบค่า GAS_WEB_APP_URL')
    };
}

try {
    url = gasUrl(env);
} catch {
    return {
        response: err(503, 'INVALID_GAS_URL',
            'พบ GAS_WEB_APP_URL แต่รูปแบบ URL ไม่ผ่านการตรวจสอบ')
    };
}
  const prepared=credentials(action,data);
  if(!prepared)return {response:err(400,'VALIDATION','กรุณาโหลดหน้าเว็บใหม่เพื่อประมวลผลรหัสผ่าน')};
  try{
    const signal=AbortSignal.timeout(24000);
    let response=await fetch(url,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'v5',version,gas,command:action,data:prepared,token,key:env.GAS_API_KEY,ip:request.headers.get('CF-Connecting-IP')||'unknown'}),
      signal,redirect:'manual'
    });
    if([301,302,303].includes(response.status)){
      const location=response.headers.get('location');
      if(!location)return {response:err(502,'UPSTREAM','ไม่พบ URL ตอบกลับ Apps Script')};
      const next=new URL(location,url);
      if(next.protocol!=='https:'||next.hostname!=='script.googleusercontent.com'||next.port||next.username||next.password)
        return {response:err(502,'UPSTREAM','ปลายทาง Redirect ไม่ถูกต้อง')};
      // A response redirect is GET only: do not forward body, session, key or headers.
      response=await fetch(next,{method:'GET',signal,redirect:'error'});
    }
    if(!response.ok)return {response:err(502,'UPSTREAM','Apps Script ไม่ตอบสนอง ตรวจสอบ Web App Deployment')};
    let j;
    try{j=await response.json();}catch{return {response:err(502,'UPSTREAM','Apps Script ไม่ส่ง JSON ตรวจสอบ URL และสิทธิ์ Web App')};}
    if(j?.version!==version||j?.gas!==gas)return {response:err(409,'VERSION','กรุณาเผยแพร่ Apps Script รุ่น 5.0 จากชุดเดียวกัน')};
    if(typeof j.success!=='boolean'||typeof j.message!=='string'||typeof j.timestamp!=='string')
      return {response:err(502,'UPSTREAM','รูปแบบ API ไม่ถูกต้อง')};
    return {j};
  }catch(e){
    if(e?.name==='TimeoutError'||e?.name==='AbortError')return {response:err(504,'TIMEOUT','ฐานข้อมูลตอบกลับช้า กรุณาตรวจสอบสถานะก่อนทำรายการซ้ำ')};
    return {response:err(502,'OFFLINE','ไม่สามารถเชื่อมต่อ Apps Script ได้')};
  }
}
function format(action,j){
  let cookie;
  if(action==='health'&&j.success)Object.assign(j.data,{build,frontendVersion:version,workerVersion:version,proxy:version,apiStatus:'OK',systemReady:!!j.data.readyToDeploy});
  if(j.success&&action==='login'){
    cookie=j.data?.token;
    if(typeof cookie!=='string'||!/^([a-f0-9-]{40,150})$/i.test(cookie))return err(502,'UPSTREAM','Session ไม่ถูกต้อง');
    j.data.token='signed-in';
  }else if((j.success&&['logout','changePassword'].includes(action))||(j.errorCode==='AUTH'&&action!=='changePassword'))cookie='';
  return json(j.success?200:STATUS[j.errorCode]||400,{success:j.success,data:j.success?j.data:null,error:j.success?null:{code:j.errorCode||'INTERNAL',message:j.message},message:j.message,errorCode:j.errorCode||null,timestamp:j.timestamp,proxyVersion:version},cookie);
}
async function media(request,env,ctx,url){
  if(!['GET','HEAD'].includes(request.method))return err(405,'METHOD','รองรับ GET เท่านั้น');
  const slot=url.pathname.split('/')[2],v=url.searchParams.get('v');
  if(!/^\/media\/(logo|cover|background)$/.test(url.pathname)||!v||!/^[a-zA-Z0-9-]{1,80}$/.test(v))
    return err(404,'NOT_FOUND','ไม่พบรูปภาพ');
  const key=new Request(url.origin+'/media/'+slot+'?v='+encodeURIComponent(v));
  // Only these three explicitly public branding slots may be cached.
  const cache=globalThis.caches?.default;
  try{
    const hit=await cache?.match(key);
    if(hit)return request.method==='HEAD'?new Response(null,{status:hit.status,headers:hit.headers}):hit;
  }catch{}
  const result=await upstream(request,env,'getBrandImage',{slot,version:v});
  if(result.response)return result.response;
  const j=result.j;
  if(!j.success)return format('getBrandImage',j);
  const {mime,base64}=j.data||{};
  if(!['image/png','image/jpeg','image/webp'].includes(mime)||typeof base64!=='string'||base64.length>700000)return err(502,'UPSTREAM','ข้อมูลรูปภาพไม่ถูกต้อง');
  const bytes=Buffer.from(base64,'base64');
  if(!bytes.length||bytes.length>512000)return err(502,'UPSTREAM','ขนาดรูปภาพไม่ถูกต้อง');
  const res=new Response(bytes,{headers:{'Content-Type':mime,'Cache-Control':'public, max-age=300, s-maxage=300','X-Content-Type-Options':'nosniff','Content-Length':String(bytes.length),'Cross-Origin-Resource-Policy':'same-origin'}});
  if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,res.clone()).catch(()=>{}));
  return request.method==='HEAD'?new Response(null,{headers:res.headers}):res;
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(url.pathname==='/media'||url.pathname.startsWith('/media/'))return media(request,env,ctx,url);
    if(url.pathname!=='/api'&&!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
    const route=url.pathname.slice(5), pathAction=Object.hasOwn(PATH_ACTION,route)?PATH_ACTION[route]:null;
    if(url.pathname!=='/api'&&url.pathname!=='/api/admin'&&(!pathAction||route.includes('/')))return err(404,'NOT_FOUND','ไม่พบ API');
    let action,data;
    if(request.method==='GET'&&route==='health'){action='health';data={};}
    else{
      if(request.method!=='POST')return err(405,'METHOD','รองรับ POST เท่านั้น');
      if(!sameOrigin(request,url)||request.headers.get('X-PNN-Client')!=='5')return err(403,'FORBIDDEN','กรุณาใช้หน้าเว็บของระบบ');
      if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))return err(415,'VALIDATION','รองรับ JSON เท่านั้น');
      let body;try{body=await readJson(request);}catch(e){return err(e instanceof RangeError?413:400,'VALIDATION',e instanceof RangeError?'คำขอใหญ่เกินกำหนด':'JSON ไม่ถูกต้อง');}
      if(!body||typeof body!=='object'||Array.isArray(body)||body.action!=='pnn5'||(body.data!=null&&(typeof body.data!=='object'||Array.isArray(body.data))))return err(400,'VALIDATION','คำขอไม่ถูกต้อง');
      if(body.version!==version||body.build!==build)return err(409,'VERSION','กรุณาโหลดหน้าเว็บรุ่น 5.0 ใหม่');
      action=body.command;data=body.data||{};
      if(!ACTIONS.has(action)||action==='getBrandImage'||(pathAction&&action!==pathAction))return err(404,'NOT_FOUND','ไม่พบคำสั่ง');
    }
    const token=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-pnn5=([a-f0-9-]{40,150})(?:;|$)/i)?.[1]||'';
    const result=await upstream(request,env,action,data,token);
    return result.response||format(action,result.j);
  }
};
