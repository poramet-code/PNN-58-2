'use strict';
// Isolate the memory-hard operation from the page's main thread and Worker CPU.
// Local library only; no network calls except fetching this same-origin asset.
importScripts('scrypt.js'+self.location.search);
self.onmessage = ({data})=>{
  try{
    const e=new TextEncoder();
    const result=data.passwords.map(password=>{
      if(typeof password!=='string'||!password.length||password.length>200)throw Error('รหัสผ่านไม่ถูกต้อง');
      const bytes=self.scrypt.syncScrypt(e.encode(password),e.encode('PNN/v3/password'),32768,8,3,32);
      return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    });
    self.postMessage({result});
  }catch(err){self.postMessage({error:'ไม่สามารถประมวลผลรหัสผ่านได้'});}
};
