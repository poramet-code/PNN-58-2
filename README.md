# PNN Attendance System 5.0 — Cloudflare Edition

ระบบเช็กชื่อและบริหารกิจกรรมของชมรมประสานงานนักศึกษาเพื่อน้องผู้ด้อยโอกาสทางการศึกษา มหาวิทยาลัยขอนแก่น

**Release 5.0.0 | Build cfa5015cffee | GAS cfa5058acade | Schema 5**

ชุดทดแทนที่ติดตั้งได้จากไฟล์ในชุดนี้เท่านั้น ไม่ต้องนำไฟล์จากรุ่นเก่ามาต่อ ไม่มีขั้นตอน build frontend, ไม่ใช้ฐานข้อมูลหรือ AI API เพิ่มเติม

> **ก่อนลบของเดิม:** ดาวน์โหลด ZIP/commit เดิม คัดลอก Google Sheets ทั้งไฟล์ เก็บ Script Properties เดิมอย่างปลอดภัย และทำสำเนา Apps Script ก่อน อย่าเพิ่งลบ deployment เดิมจนกว่าระบบใหม่ทดสอบผ่านบนสำเนา Google Sheets จริง โดยเฉพาะ AUTH_PEPPER และ IMAGE_FOLDER_ID หากใช้ข้อมูลเดิม

## 1. สถาปัตยกรรมและรายการฟังก์ชันที่รักษาไว้

ตรวจ Repository https://github.com/poramet-kotthong/PNN-58-2 สาย main ณ commit 6974aebfe63a9ea3f8781c61152f57985b096d81 โดยดาวน์โหลด ZIP รายการไฟล์จริง: public (HTML 4 หน้า, CSS, JavaScript, ฟอนต์และไอคอน local), Apps Script 4 ไฟล์, proxy, credential helper, tests, README เดิม และ schema/API/deployment docs การตรวจนี้ไม่รวมฐานข้อมูลและ deployment จริงขององค์กร

ระบบ 5.0 เป็น full replacement ที่นำ logic รุ่น 4.0 ซึ่งมีการทดสอบอยู่แล้วมารักษาและปรับปรุง ไม่ใช่ patch สำหรับ merge กับ repo เก่า เปลี่ยน proxy/config/routing ทั้งชุดให้ใช้ Worker, release protocol ใหม่, เพิ่มระบบ media และปรับการย่อภาพ/UI/ตรวจ readiness, ย้าย scrypt work factor ไปที่ browser เฉพาะการ login/admin เพื่อเลี่ยง CPU หนักบน Worker, และคง schema เดิมเพื่อลดความเสี่ยง

| ส่วน | สิ่งที่รักษา / ปรับปรุง |
|---|---|
| หน้าสาธารณะ | กิจกรรมหลัก, เวลาเปิด-ปิด, ตรงเวลา/สาย, รหัสนักศึกษา 10 หลัก, ตรวจสิทธิ์, PIN เมื่อเปิด, signed ticket อายุ 3 นาที, หลักฐาน/รายการซ้ำ, poster, ข่าวประกาศ |
| Admin | Dashboard, กิจกรรม (สร้าง แก้ คัดลอก เลือก เปิด ปิด เก็บย้อนหลัง), QR/download/copy link, สมาชิก CSV preview/import/export, ฝ่าย, ประวัติและแก้สถานะพร้อมเหตุผล, รายงาน/พิมพ์, ข่าวประกาศ, ตั้งค่า/ธีม, audit, backup, ตรวจระบบ |
| สิทธิ์ | SUPER_ADMIN, ADMIN, VIEWER, REGISTRATION_STAFF พร้อม can_correct, revoke sessions, change password, server-side role |
| List/Live | รายชื่อสาธารณะเปิด/ปิด/แสดงจำนวน/ชื่อย่อ, pagination/filter, ทีมทะเบียน, snapshot สิทธิ์, live QR, เปอร์เซ็นต์/เวลา/รายชื่อย่อ/กลุ่มฝ่าย, เต็มจอ, หยุด polling เมื่อซ่อนแท็บ |
| รูปภาพ | โลโก้องค์กร, ภาพปก, พื้นหลัง (ตรงกับ source เดิม), รวมโปสเตอร์ ประกาศ และโปรไฟล์; JPG/PNG/WebP, preview, เปลี่ยน/นำออก/คืนค่าเริ่มต้น, ย่ออัตโนมัติ, ตรวจ signature, metadata ใน Images + reference/version ใน Settings, Drive private |
| ป้องกันข้อมูลสูญหาย | setup/migrate idempotent, สำรองก่อน migration, append header, ไม่ลบ record, ตรวจ can_correct, legacy incomplete snapshot warning |
| ประสิทธิภาพ | Static assets CDN, local font/icon/QR, batch Sheets, per-request cache, presentation cache + revision, dashboard หนึ่ง request, lazy loading, pagination, debounce, image cache 5 นาทีแยกตาม immutable version |

Browser → Cloudflare Workers Static Assets / Worker same-origin API → HTTPS Google Apps Script /exec → Google Sheets / Drive

- Static assets ปกติไม่ต้องผ่าน Worker script; Worker-first เฉพาะ /api และ /media, ไม่มี SPA fallback
- ไม่ส่ง GAS URL, key, pepper, session token หรือ Drive ID ถึง client; session cookie Secure/HttpOnly/SameSite=Strict
- ระบบคงชื่อชีต Students (สมาชิก), Events (กิจกรรม) แทนการเปลี่ยนเป็น Members/Activities เพื่อรักษาข้อมูลเดิม, รวม EventMembers, Announcements, Images, Sessions ที่ระบบเดิมจำเป็นต้องใช้
- รูปสามตำแหน่งใน Settings เก็บ ref img:UUID; UUID คือ version ใหม่ทุกครั้งที่อัปโหลด metadata/Drive ID อยู่ใน Images เพื่อไม่เขียนซ้ำ ไม่เก็บ base64 ใน Sheet
- โดเมน short: Worker name เริ่มต้น pnn-attendance, ตั้งชื่อให้ตรง Dashboard และ wrangler.jsonc

## 2. Google Sheets

1. เปิด Google Drive → New → Google Sheets (สำหรับ fresh install ใช้ชีตว่าง; ถ้าจะ migrate ใช้ **สำเนา** ของชีตเดิมก่อน)
2. จาก URL https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit คัดเฉพาะ ID ระหว่าง /d/ และ /edit
3. ไม่ต้องสร้างตารางเอง ระบบสร้าง headers และ settings ให้โดยอัตโนมัติ
4. ใช้ Google account เจ้าของชีตและ Drive เดียวกับ Apps Script; ไม่เปิดแชร์ชีตหรือโฟลเดอร์ภาพสาธารณะ

## 3. Google Apps Script

### 3.1 ติดตั้งโค้ด
1. ใน Google Sheets เปิด Extensions → Apps Script หรือสร้าง standalone ที่ https://script.google.com/
2. เก็บสำเนาโค้ดเดิมก่อน หากเริ่มโปรเจกต์ใหม่จะปลอดภัยกว่า
3. ใน Editor สร้าง Script files ชื่อ Code, Attendance, Admin (ระบบเติม .gs ให้)
4. คัดลอกไฟล์ **ทั้ง 3** จาก ZIP Apps Script รุ่น 5.0 ลงไฟล์ชื่อตรงกัน ห้ามผสมรุ่น 4.0
5. Project Settings → Show "appsscript.json" manifest file in editor → คัดลอก appsscript.json จาก ZIP ทับ manifest; timezone Asia/Bangkok, V8, Sheets/Drive scopes
6. Save ทุกไฟล์ ตรวจว่ามีแค่ 4 ไฟล์ใน ZIP

### 3.2 Script Properties

Project Settings → Script Properties → Add script property:

| Property | ค่าที่ต้องใส่ |
|---|---|
| SPREADSHEET_ID | ID จากข้อ 2 |
| API_KEY | รหัสสุ่มยาวอย่างน้อย 32 bytes ที่คุณสร้างเอง ต้องตรง GAS_API_KEY ใน Worker |
| AUTH_PEPPER | รหัสสุ่มลับแยกจาก API_KEY; setup สร้างให้ถ้าไม่มีข้อมูล credentials เดิม |
| BOOTSTRAP_USERNAME | ชื่อแอดมินแรก เช่น ชื่อที่คุณเลือกเอง (3–50 ตัว a-z, 0-9, _, . หรือ -) เฉพาะ fresh install |
| BOOTSTRAP_PROOF | ทางเลือกที่แนะนำ ใช้คำสั่ง node scripts/bootstrap-proof.cjs ใน ZIP GitHub บนเครื่องที่ไว้ใจได้ |
| BOOTSTRAP_PASSWORD | ทางเลือกแทน BOOTSTRAP_PROOF ถ้าไม่ใช้ Node: รหัสผ่านสุ่ม 16–200 ตัวอักษร ตั้งชั่วคราวใน Script Properties ระบบลบหลัง bootstrap; ไม่ตั้งสองวิธีพร้อมกัน |

สร้าง secret ด้วย password manager หรือคำสั่ง openssl rand -hex 32 บนเครื่องส่วนตัว ห้ามใส่ใน GitHub, README, chat หรือ query string

**Migration:** คัดลอก AUTH_PEPPER เดิมตรงตัว (ถ้าเปลี่ยนจะไม่สามารถตรวจสอบ password hash และ PIN เดิมได้) และ IMAGE_FOLDER_ID เดิมถ้ามี; API_KEY สามารถเปลี่ยนโดยตั้งให้ตรง Worker. ไม่ต้องตั้ง bootstrap ถ้ามีบัญชีเดิม. ตรวจสอบก่อนว่าบัญชี Super Admin เดิมยังใช้งานได้

### 3.3 setup และยืนยัน
1. เลือกฟังก์ชัน setupSystem ใน dropdown → Run → Review permissions → อนุญาตสิทธิ์ Sheets และ Drive ให้โปรเจกต์ของคุณ
2. ถ้า fresh install และได้ตั้ง bootstrap property ระบบสร้าง Super Admin โดยไม่มี public default password; ถ้าข้าม ให้ตั้ง properties แล้วรัน bootstrapAdmin โดยตรงหรือรัน setupSystem ซ้ำ
3. เลือก verifyInstallation → Run → Execution log ควรพบ schemaVersion "5", version "5.0.0", gasBuild "cfa5058acade", routeCount 41, errors [], activeSuperAdmins อย่างน้อย 1, readyToDeploy true
4. หากพบ errors อย่าฝืน deploy; ตรวจ Header/ID/ข้อมูลซ้ำและสำเนาก่อนแก้
5. หากต้องการสร้างฝ่ายเริ่มต้นระบบเดิม 11 ฝ่าย เรียก installDepartments() เฉพาะชีต Departments ว่าง; หรือสร้างผ่านหน้า Admin

### 3.4 Deploy Web App
1. Deploy → New deployment → Select type → Web app
2. Description: PNN 5.0.0
3. Execute as: Me (เจ้าของระบบ)
4. Who has access: Anyone (ไม่ใช่ Anyone with Google Account) เพื่อให้ Worker เรียกได้โดยไม่ต้องส่ง OAuth cookie. หากองค์กรจำกัดตัวเลือก ให้ติดต่อผู้ดูแล Google Workspace; ไม่ควรลดความปลอดภัยของชีต
5. Deploy, อนุญาตหากมี prompt, คัดลอก Web app URL ที่ลงท้าย **/exec**. ห้ามใช้ /dev หรือ Apps Script editor URL
6. การเปิด URL GAS ตรงๆ ผ่าน browser จะแสดงข้อความ POST only เป็นพฤติกรรมที่ตั้งใจไว้; ต้องใช้ /api/health บน Worker
7. เมื่อต้องแก้ GAS ในอนาคต: Deploy → Manage deployments → Edit → New version → Deploy เพื่ออัปเดต /exec จริง การกด Save อย่างเดียวไม่อัปเดต deployment

## 4. GitHub

1. สำรอง repo ก่อน (Download ZIP หรือ tag/branch backup)
2. จะใช้ repo PNN-58-2 หรือ repo ใหม่ก็ได้ แนะนำ repo ใหม่เพื่อทดสอบก่อน
3. แตก ZIP GitHub แล้วเข้าโฟลเดอร์ที่เห็น wrangler.jsonc, package.json, package-lock.json, src/, public/, google-apps-script/, tests/, scripts/, README.md, TEST_REPORT.md, .gitignore และ .dev.vars.example
4. Upload **เนื้อหาภายใน** ZIP ไปที่ root branch main ไม่อัปโหลด ZIP ไฟล์เดียวหรือโฟลเดอร์ครอบอีกชั้น ตรวจ hidden files .gitignore/.dev.vars.example ด้วย
5. ไม่ต้องใส่ API_KEY, AUTH_PEPPER, GAS URL, passwords หรือไฟล์ .dev.vars จริงใน repo

```
repository root/
  wrangler.jsonc         # worker, assets, routing
  package.json
  package-lock.json
  .gitignore
  .dev.vars.example
  src/
    worker.js
    release.json
  public/
    index.html
    admin.html
    list.html
    live.html
    _headers
    assets/
    css/style.css
    js/
  google-apps-script/
    appsscript.json
    Code.gs
    Attendance.gs
    Admin.gs
  scripts/bootstrap-proof.cjs
  tests/
  README.md
  TEST_REPORT.md
```

## 5. Cloudflare Workers & Pages (ไม่ใช่ Pages application)

1. เข้าสู่ https://dash.cloudflare.com/ → Workers & Pages
2. Create application → Import a repository / Connect GitHub → เลือก GitHub account และ Repo ที่เพิ่งอัปโหลด
3. ตั้งชื่อ Worker ให้ตรงกับ name ใน wrangler.jsonc: **pnn-attendance** หาก Dashboard มีชื่อซ้ำให้เลือกชื่อใหม่และแก้ name ก่อนเชื่อม
4. ตั้ง Workers Builds ตามนี้

| ช่อง | ค่าที่กรอก |
|---|---|
| Production branch | main |
| Root directory | / หรือเว้นว่างเพื่อใช้ repository root หาก UI ระบุว่า optional |
| Build command | เว้นว่าง (ไม่ต้อง build frontend) |
| Deploy command | npx wrangler deploy |
| Preview builds | ปิดในระยะแรกตามต้องการ |
| Protect with Cloudflare Access | ปิดสำหรับเว็บไซต์เช็กชื่อสาธารณะ; ระบบมี admin auth ของตนเอง |

5. เริ่ม Deploy Worker; หากมีขั้นตอนสร้าง Deploy token ให้ใช้ token ที่ Cloudflare สร้างสำหรับ build ตามสิทธิ์ที่จำเป็น
6. ไป Worker → Settings → Variables and Secrets (หรือ Settings → Variables) → Add **Secret** ไม่ใช่ build-time variable:

| Secret name | ค่า |
|---|---|
| GAS_WEB_APP_URL | URL /exec จากขั้นตอน 3.4 |
| GAS_API_KEY | ค่าเดียวกับ Script Property API_KEY |

7. บันทึก/Deploy changes; ถ้าตั้ง secret หลัง Deploy ครั้งแรก ทดสอบใหม่ด้วย deployment ล่าสุด
8. ที่ Worker Overview เปิดโดเมน https://pnn-attendance.<subdomain>.workers.dev ของคุณ (ตัวอย่าง ไม่ใช่ชื่อนี้ตรงตัว); ใช้ URL จริงใน Dashboard
9. เปิด URL เดียวกันต่อท้าย /api/health แล้วดู JSON; ตรวจ success=true, database=true, backend/worker/frontend 5.0.0, schemaVersion "5", systemReady=true. ตรวจละเอียดใน Admin เมนูตรวจระบบ/ตรวจฐานข้อมูล
10. เปิด / (หน้าเช็กชื่อ), /admin.html, /list.html, /live.html. Cloudflare อาจ normalize URL .html เป็น /admin, /list, /live ซึ่งถูกต้อง API ไม่ควรถูก redirect กลับหน้า index
11. หากใช้ custom domain ตรวจ HTTPS และความยาว QR URL ไม่เกิน 106 bytes

เอกสารทางการที่ใช้ตรวจ configuration:
- https://developers.cloudflare.com/workers/static-assets/binding/
- https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
- https://developers.cloudflare.com/workers/static-assets/headers/
- https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/
- https://developers.cloudflare.com/workers/platform/limits/

## 6. ทดสอบหลัง Deploy (ก่อนใช้ข้อมูลจริง)

- /api/health เป็น JSON; /api/unknown เป็น 404 JSON ไม่ใช่ HTML
- เข้าสู่ระบบ Super Admin, ดู Dashboard, ตรวจฐานข้อมูล
- ตั้งค่าเว็บไซต์: อัปโหลดโลโก้, ภาพปก, พื้นหลัง ทั้งสามไฟล์; ดู preview กดบันทึกและเปิดหน้าเช็กชื่อ/รายชื่อ/จอสดตามตำแหน่งที่ใช้
- เปลี่ยน/นำออกแต่ละภาพและทดสอบใหม่; ไม่ต้อง deploy; URL version เปลี่ยนสำหรับไฟล์อัปโหลดใหม่
- เพิ่มฝ่ายและสมาชิกทดสอบ, เปิดกิจกรรม ณ วัน/เวลาปัจจุบัน, เลือกฝ่ายหรือสมาชิกที่มีสิทธิ์, ตั้ง PIN (ถ้าต้องการ), QR ดาวน์โหลดและสแกนด้วยมือถือ
- ทดลองรหัสนักศึกษาถูก/ผิด, ตรงเวลา/สาย, PIN ผิด/ถูก, check-in ซ้ำ, เช็กชื่อพร้อมกัน
- ดูประวัติ, สถานะ, report/filter/export/print; ทดลองแก้สถานะพร้อมเหตุผลและดู audit
- ทดสอบ Viewer/ทีมทะเบียน/Can Correct และ revoke session
- ทดสอบ Live progression, จำนวนผู้มีสิทธิ์, รายการล่าสุด และ auto-refresh
- ทดสอบ laptop/มือถือจริง, network ช้า, quota และ CPU ของ Cloudflare Free โดยเฉพาะ login/create/change password; อย่าเริ่มใช้ข้อมูลจริงจนผ่าน

## 7. การจัดการรูป 3 รายการ

ใน Admin → ตั้งค่าเว็บไซต์ (SUPER_ADMIN) → โลโก้องค์กร / ภาพปก / พื้นหลัง. เลือกไฟล์บนมือถือหรือคอมพิวเตอร์ (JPG, PNG, WebP สูงสุด 20 MB ก่อนย่อ), preview, save. บีบอัด/ลดด้านยาวสูงสุด 1600 px และไม่เกิน 500 KB โดยรักษาสัดส่วนและ transparency ของ PNG/WebP; GAS ตรวจชนิด/ขนาด/signature อีกครั้ง. อัปโหลด Drive ก่อนบันทึก Settings; ถ้าภาพใหม่ผิดพลาด settings เดิมจะไม่เปลี่ยน

Worker ใช้ /media/logo?v=UUID, /media/cover?v=UUID และ /media/background?v=UUID. Cache API + Browser cached 300 วินาทีตาม slot / UUID; เปลี่ยนรูปจะได้ URL ใหม่ทันทีหลัง settings revision อัปเดต. URL รูปสาธารณะเก่าที่เคย cache แล้วอาจเข้าถึงได้ถึง 5 นาที (ไม่ควรใช้ข้อมูลส่วนบุคคลหรือรูปที่เป็นความลับเป็น branding); ไม่มี global purge เพราะไม่ใช้ API token เพิ่ม. กดย้ายออกจะกลับสู่ค่าเริ่มต้นแบบไม่มีภาพและ PNN brand mark. ไฟล์ Drive เก่าไม่ลบทิ้งเพื่อไม่ให้การลบรูปกระทบ reference/ข้อมูลย้อนหลัง; เจ้าของสามารถตรวจไฟล์ไม่ได้ใช้งานและลบเองโดยสำรองก่อน. รูป external HTTPS เดิมยังรองรับ แต่รูปใหม่แนะนำอัปโหลดผ่านระบบ ไม่ใช้ Drive share link

## 8. การแก้ปัญหา

| อาการ | วิธีตรวจและแก้ |
|---|---|
| Didn't Build / Deployment Failed | ตรวจ root directory ให้ wrangler.jsonc อยู่ระดับบน, package.json/lock ครบ, Worker name ตรง, main branch, deploy command npx wrangler deploy, build command เว้นว่าง |
| API 404 หรือ HTML | เข้า URL Worker ที่ถูกต้อง, ไม่ใช้ Pages, ตรวจ /api/health กับ /api/unknown; ตรวจ assets.run_worker_first และไม่มี index fallback |
| NOT_CONFIGURED 503 | ตั้ง runtime Worker Secrets ให้ครบ, GAS_WEB_APP_URL ลงท้าย /exec, API_KEY ตรงกัน |
| UPSTREAM 502 | GAS ต้อง deploy execute as Me / Anyone และเป็น URL /exec; ถ้ากลับ HTML login page แสดงว่าการแชร์หรือ URL ไม่ถูกต้อง |
| VERSION 409 | ใช้ GAS 5.0.0 + Worker 5.0.0 + frontend และ build ID เดียวกัน, Deploy Apps Script New version แล้วโหลดหน้าใหม่ |
| SCHEMA 503 | รัน setupSystem / verifyInstallation; ตรวจ SPREADSHEET_ID, SCHEMA_DB, missing headers, can_correct; ใช้ backup หากพบข้อมูลซ้ำ |
| AUTH / Login | ตรวจ username, password, active role, AUTH_PEPPER เดิม; lockout 10 นาทีหลังผิดหลายครั้ง; ยืนยันว่า cookie เปิดใช้งานบน HTTPS |
| Worker CPU limit (1102) | Cloudflare Free จำกัด CPU; scrypt work factor ทำใน browser เฉพาะ Admin/ทีมทะเบียนเพื่อลด CPU ของ Worker. ตรวจ Worker Analytics และทดสอบ quota จริง โดยเฉพาะ request อัปโหลดรูป/export ขนาดใหญ่ |
| TIMEOUT/BUSY | รอและตรวจรายการเช็กชื่อเดิมก่อนส่งซ้ำ; lookup/list/read retry ได้ แต่ไม่ auto-retry write |
| ภาพไม่แสดง | ตรวจ file type/size, กดบันทึก Settings หลัง preview, ตรวจ URL /media/slot?v=UUID และ reload หน้า; รูปภายนอกต้องเป็น HTTPS |
| Live ช้า | ตรวจ polling (เริ่ม 20 วินาที), quota Apps Script และปริมาณ row; revision ลดการส่งข้อมูลซ้ำ |

## 9. Development / อัปเดตเวอร์ชัน

Node 22+; npm ci; npm test; npm run dry-run; npm run test:runtime; npx playwright install chromium; npm run test:browser; npm run test:performance. ใช้ npm run dev พร้อม .dev.vars เฉพาะเครื่องทดสอบ, ห้าม commit. Browser test ใช้ emulator ไม่ใช่ข้อมูลจริง. อ่าน TEST_REPORT.md เพื่อดูว่าทดสอบจริงอะไรบ้าง

ทุกครั้งที่แก้ API/GAS หรือ frontend ให้เพิ่ม version/build fingerprint ให้ตรงกันใน src/release.json, public/js/release.js, HTML comment และ ?v= ของไฟล์ assets ใน HTML ทั้ง 4 หน้า, และ RELEASE/GAS_BUILD ใน Code.gs; deploy GAS ก่อน Worker ชุดเดียวกัน. เก็บสอง ZIP release คู่กันเสมอ

ข้อจำกัด: Google Sheets ไม่มี ACID transaction หลายชีตเต็มรูปแบบ; ป้องกัน race ด้วย ScriptLock และตรวจซ้ำจาก Sheet จริง. รองรับกิจกรรมหลักหนึ่งรายการพร้อมกันตามระบบเดิม; QR + PIN ไม่ใช่การยืนยันสถานที่/ตัวบุคคลแบบมหาวิทยาลัย. ขีดจำกัดและ latency ของบริการฟรีขึ้นกับปริมาณข้อมูล/ผู้ใช้จริง. Modern scrypt proof รักษาความเข้ากันได้กับบัญชีเดิมโดยคำนวณใน browser; ต้องทดสอบ CPU quota จริง ไม่มีการรับประกันว่า Free tier จะรองรับทุกระดับการใช้งาน

---

## 10. Database schema


ใช้ชื่อชีตเดิม `Students` (Members) และ `Events` (Activities) เพื่อ migration โดยไม่สร้างข้อมูลซ้ำ. ทุก header ใช้ snake_case ตามรายการนี้ ลำดับยืดหยุ่น แต่ชื่อคอลัมน์ต้องไม่ซ้ำ. ระบบไม่ใช้เลขแถวเป็น Primary Key; เลขแถวเป็นตำแหน่งภายใน request หลังค้นจาก ID เท่านั้น

| Sheet | Header (schema 5) | Key |
|---|---|---|
| Students | student_id, full_name, nickname, year, faculty, department, status, profile_image, updated_at | student_id (normalized) |
| Departments | department_id, department_name, status, updated_at | department_id; ชื่อ normalize ไม่ซ้ำ |
| Events | event_id, event_name, event_date, start_time, late_time, end_time, event_status, created_at, description, mode, archived, eligible_departments, pin_hash, poster, snapshot_at, snapshot_source, updated_at, eligible_students | event_id |
| Attendance | attendance_id, event_id, student_id, date, check_in_time, status, created_at, updated_at, updated_by, reason | attendance_id; (event_id, student_id) unique |
| Admins | admin_id, username, display_name, role, status, salt, password_hash, created_at, updated_at, can_correct, failed_attempts, locked_until | admin_id; username unique |
| Sessions | session_id, admin_id, token_hash, expires_at, revoked, created_at | session_id, token_hash |
| Settings | setting_key, setting_value | setting_key |
| AuditLogs | log_id, admin_id, action, target_id, old_value, new_value, timestamp, reason | log_id |
| EventMembers | event_id, student_id, full_name, nickname, year, faculty, department, snapshot_at | (event_id, student_id) |
| Announcements | announcement_id, title, body, image, start_at, end_at, status, updated_at | announcement_id |
| Images | image_id, drive_id, mime, visibility, created_at, owner_id | image_id |

### ชนิดข้อมูลและข้อกำหนด
- ID ใหม่เป็น UUID ยกเว้น student_id เป็นรหัสนักศึกษา 10 หลักรูปแบบ `000000000-0` (อนุญาตนำเข้าแบบไม่มีขีดและ normalize); student_id คงเป็นข้อความเพื่อรักษาเลขศูนย์นำหน้า. ไม่อ้างเลขแถวเป็น ID
- วันท้องถิ่น `yyyy-MM-dd`, เวลา `HH:mm`, check_in_time `HH:mm:ss`; timestamp ท้องถิ่น Asia/Bangkok `yyyy-MM-dd HH:mm:ss.SSS` (ข้อมูลเดิมที่ไม่มีเศษวินาทีคงอยู่). expires_at และ locked_until เป็น epoch milliseconds. API envelope timestamp UTC ISO-8601
- Events: start_time ≤ late_time ≤ end_time และ start_time < end_time ในวันเดียวกัน; mode auto/manual_open/manual_closed; archived true/false; event_status open/closed. Manual open เปิดได้เฉพาะวันกิจกรรมและก่อนเวลาปิด
- eligible_departments คั่นด้วย |; eligible_students คั่นด้วย | สูงสุด 500 คน; รวมสิทธิ์แบบ OR; ถ้าทั้งสองว่างให้สมาชิก active ทุกคน. Snapshot freeze รายชื่อเมื่อเลือก/เปิดกิจกรรม
- EventMembers เก็บชื่อ/ฝ่ายเดิมเพื่อรายงาน ไม่ปรับตามการแก้ไข Students ย้อนหลัง. ถ้า legacy snapshot ไม่ครบ จะมี warning; อาจแสดงเฉพาะข้อมูลที่มีจริง ไม่สร้างรายชื่อย้อนหลังเอง
- Attendance: มา, มาสาย, ขาด, ลา, ยังไม่เช็กชื่อ หรือ extra_states ที่ตั้งไว้. ขาดหลังปิดคำนวณจาก snapshot โดยไม่เขียนหลายแถว. คู่ event_id/student_id unique ภายใต้ lock และตรวจซ้ำจาก Sheet จริง
- Admins: SUPER_ADMIN, ADMIN, REGISTRATION_STAFF, VIEWER; Active/Inactive ใช้ค่าตัวเล็ก active/inactive. can_correct ใช้ true/false (ว่าง = false สำหรับทีมทะเบียน). failed_attempts และ locked_until ใช้ล็อกหลังรหัสผิด 8 ครั้ง 10 นาที. Salt สุ่มต่างบัญชี, password_hash เป็น s3.HMAC ของ scrypt proof + random salt + secret pepper; บัญชีเดิม legacy digest upgrade หลังเข้าสู่ระบบ
- Sessions: เก็บ hash ของ token เท่านั้น, อายุ 6 ชั่วโมง; revoke เมื่อออกจากระบบ, เปลี่ยนสิทธิ์/รหัสผ่าน หรือย้าย schema
- Settings: site_name, organization_name, footer, welcome_text, contact, logo, cover, background, primary_color, secondary_color, dark_mode, public_list (off/count/names), live_groups, checkin_enabled, pin_enabled, extra_states, active_event_id, poll_seconds (15–60 เริ่ม 20). ชื่อ/สี/โลโก้ที่มีอยู่คงเดิม ยกเว้นชื่อระบบ 3.0/4.0 ที่ตรงค่ามาตรฐานจะอัปเดตเป็น 5.0
- AuditLog: old/new JSON หรือข้อความ; ปกปิด password, salt, token, pin_hash; ไม่ใช่ transaction log แบบ ACID. จำกัดการเข้าถึงเฉพาะ SUPER_ADMIN
- Images: ไฟล์ใน Google Drive ไม่ตั้งแชร์สาธารณะเอง, reference img:UUID; สาธารณะให้เฉพาะภาพที่ผูกกับงาน/ตั้งค่าและประกาศที่เปิดอยู่

### Migration
`setupSystem()` / `initializeDatabase()` / `migrate()`: สำรอง Spreadsheet ที่มีข้อมูลก่อนย้าย schema; append header ที่ขาดเท่านั้น, ไม่ลบ/เปลี่ยนลำดับ header เดิม และเขียนเฉพาะคอลัมน์ที่ระบบรู้จัก. ตรวจคีย์และความซ้ำก่อนประกาศ ready. Admins.can_correct ที่หายจะถูกเพิ่มเป็นช่องว่าง (ไม่อนุญาตโดยปริยาย). Revocation sessions เดิมใน schema upgrade. ผูก SCHEMA_DB กับ SPREADSHEET_ID.

หากพบ header ซ้ำ, ID ซ้ำ, คีย์เดิมที่จำเป็นหาย หรือ reference กิจกรรมผิด ให้หยุดแล้วแก้ที่สำเนาทดสอบ/ตรวจไฟล์สำรองก่อนรันอีกครั้ง. ไม่มีการลบ/merge records ให้อัตโนมัติ. สำหรับชีตที่ใช้ชื่อหรือโครงสร้างอื่นนอก schema เดิม ต้อง map ข้อมูลก่อน ไม่อนุมานให้เอง.

### Performance และสิทธิ์
Header mapping และ row cache ต่อ execution; อ่านช่วงใช้จริง, เขียนกลุ่มคอลัมน์/แถว contiguous ด้วย setValues, ไม่แตะคอลัมน์เสริม. Cache presentation keyed by schema binding + GAS_BUILD + revision รายชีต; invalidation หลัง flush. สิทธิ์ผู้ดูแลและ attendance ไม่ยืนยันด้วย cache. ห้ามแชร์ Spreadsheet/Drive backup/Script Properties แก่บุคคลทั่วไป.

## 11. API Documentation


## Endpoint
`POST /api` หรือเส้นทางเฉพาะ `POST /api/bootstrap`, `/api/login`, `/api/lookup`, `/api/checkin`, `/api/list`, `/api/live`, `/api/admin`; JSON + Header `X-PNN-Client: 5`; same-origin. Public health: `GET /api/health`. Frontend ใช้ `api(action,data)` จาก app.js ซึ่งนำ version/build จาก js/release.js และไม่เก็บ secret.
```json
{"action":"pnn5","command":"getActiveEvent","version":"5.0.0","build":"<จาก src/release.json>","data":{}}
```
Proxy ใช้ HttpOnly cookie `__Host-pnn5`; ส่ง `{action:"v5", command, version, gas, data, token, key, ip}` ไป GAS ด้วย TLS; client ห้ามส่ง key/token เอง; เฉพาะ login/saveAdmin/changePassword ส่ง scrypt proof ที่คำนวณ local. Browser ใน Admin/ทีมทะเบียนใช้ Web Worker แยกจาก UI สร้าง scrypt proof ด้วย local scrypt-js 3.0.1 (MIT, N=32768,r=8,p=3), Worker ตรวจรูปแบบ proof แล้วส่งต่อ GAS ซึ่งทำ HMAC ด้วย salt ของบัญชีและ pepper; ไม่คืน token จริงแก่ JS. Proof เป็น credential เช่นเดียวกับรหัสผ่าน ห้าม log หรือเก็บใน browser storage. Raw password ส่งผ่าน HTTPS เพื่อรองรับการตรวจบัญชี legacy และ policy ความยาว; ไม่เก็บลงฐานข้อมูล. ไม่ลด work factor. GAS ตรวจ key และ version/GAS_BUILD ก่อน route ทุกครั้ง.
```json
{"success":true,"data":{},"error":null,"message":"สำเร็จ","errorCode":null,"timestamp":"2026-12-24T00:00:00.000Z","proxyVersion":"5.0.0"}
```
เมื่อผิดพลาด: success false, data null, error {code,message}, errorCode + message. GAS response มี version และ gas; Proxy เปรียบเทียบก่อนส่ง. ห้ามใช้ stack trace ใน client.

### สิทธิ์
P = Public; V = authenticated VIEWER/ADMIN/SUPER_ADMIN; E = ADMIN/SUPER_ADMIN; C = E หรือ REGISTRATION_STAFF ที่ can_correct=true; S = SUPER_ADMIN. REGISTRATION_STAFF ใช้ V ได้เฉพาะ sessionInfo/logout/changePassword/getLiveRoster/getEvents. ทุก action ยกเว้น P ต้อง auth จาก Sessions/Admins จริง

### Request/Response
page เริ่ม 1, limit 1–200 (default 25). q คือข้อความค้นหา. `revision` เป็น opaque digest จาก response ก่อนหน้า; ถ้าตรงอาจได้ `{notModified:true,revision,serverTime/asOf}` แทน dataset. TTL cache ระบุในตาราง; ทุก write ทำ invalidation ตามชีต.

| Action | สิทธิ์ | Data parameters หลัก | Response data | Cache |
|---|---|---|---|---|
| health | P | {} | backend, gasBuild, schemaVersion, database marker + Settings header + admin credential presence, serverTime, proxy, build | none |
| getActiveEvent | P | revision? | event,state,summary,settings,announcements,serverTime,revision | 45s |
| getDisplay | P | revision? | event,state,summary,groups,recent,settings,legacy,serverTime,revision | 45s |
| getAttendees | P | page,limit,q,department,status,revision? | eventId,event,mode,items,total,late,filteredTotal,page,limit,departments,revision | 45s |
| getStudentById | P | eventId,studentId | ID, masked name,event,ticket signed 3 min | none |
| saveAttendance | P | eventId,studentId,ticket,pin? | receipt: duplicate,name,event,eventId,date,time,status,reference | none / lock |
| getBrandImage | Worker /media only | slot, version UUID | mime,base64 เฉพาะ ref ปัจจุบันใน Settings | Worker/browser 300s |
| getImage | P | ref (img:UUID) | mime,base64,เฉพาะภาพสาธารณะที่ถูกอ้างอิง | browser memory |
| login | P | username,password | user, expiresAt, signed-in marker + secure cookie | none |
| sessionInfo | V | {} | admin_id,username,display_name,role,status,can_correct,updated_at | none |
| logout | V | {} | loggedOut | none / lock |
| changePassword | V | oldPassword,newPassword | changed; revoke sessions & clear cookie | none / lock |
| getDashboard | V | eventId?,includeOptions?,revision? | member/activity counts,summary,event,byDepartment,recent,latest,eventOptions,trend,asOf,legacy,revision | 20s data only |
| getEvents | V | q,page,limit,archived=all? | paginated event items incl has_pin/state, active | none |
| getStudents | E | page,limit,q,department,faculty,year,status,export? | paged members/filter catalogs, or export items ≤5000 | none |
| getDepartments | V | eventId?,q,page,limit | paged departments/member counts/summary/legacy | 45s |
| getReport | V | eventId?,studentId?,from?,to?,department?,status?,q,page,limit,export? | paged rows,summary,progressSummary,byDepartment,trend,progressByEvent/Department,legacy; export items ≤5000 | none |
| getLiveRoster | V | eventId?,revision? | event,state,summary,groups.members,viewer,extra,asOf,legacy,revision | 20s data only |
| getAuditLogs | S | q,page,limit | paginated audit items | none |
| getSettings | S | {} | settings | none |
| getAnnouncements | E | q,page,limit | paginated announcements | none |
| getPrivateImage | E | ref | mime,base64 | browser session memory |
| saveEvent | E | event_id? (edit),event_name,event_date,start_time,late_time,end_time,description?, eligible_departments[], eligible_students (array or comma/pipe string)?, poster?,pinAction=keep/set/remove,pin?,expected_updated_at? | id | lock |
| copyEvent | E | eventId | id new, no PIN/snapshot/check-in copied | lock |
| selectEvent | E | eventId | id,state; auto + close previous | lock |
| openEvent | E | eventId | id,state; manual only same day before end | lock |
| closeEvent | E | eventId | id | lock |
| archiveEvent | E | eventId | id; preserves rows | lock |
| saveStudent | E | student_id,full_name,nickname?,year?,faculty?,department?,status?,profile_image?,overwrite?,expected_updated_at? | student_id | lock |
| importStudents | E | rows[1..100], preview? | result per row,successCount,failed,preview; no overwrite | lock |
| bulkStudents | E | ids[1..100],status active/inactive | count | lock |
| saveDepartment | E | department_id?,department_name,status?,confirmSimilar?,expected_updated_at? | id | lock |
| updateAttendanceStatus | C | eventId,studentId,status,reason,expected_updated_at? | student_id; audit original and changed values | lock |
| saveAnnouncement | E | announcement_id?,title,body,start_at?,end_at?,image?,status? | id | lock |
| uploadImage | E | mime jpeg/png/webp,base64 <=500KB decoded,private? | ref | lock |
| saveSettings | S | subset of allowed setting keys (schema doc) | updated public settings | lock |
| diagnostics | S | {} | counts,errors,warnings,database,routeCount,version,schemaVersion,activeSuperAdmins | none |
| createBackup | S | {} | completed,at; backup private Drive, no ID returned | lock |
| getAdmins | S | q,page,limit | safe paginated items, no hash/salt/counters | none |
| saveAdmin | S | admin_id?,username,display_name,role,status,can_correct,password? (required for create),expected_updated_at? | id | lock |
| revokeAdmin | S | admin_id | revoked | lock |

Public event fields exclude pin_hash; full student ID is returned only to caller who entered the ID or authorized roles. Public list default count. No photographs/IDs/full names in display payload. Report Viewer excludes reason.

### Error codes
AUTH 401 (login invalid, session expired); FORBIDDEN 403 (role/API key/CSRF); NOT_FOUND 404; RATE_LIMIT 429; CONFLICT 409; VERSION 409; BUSY 503; VALIDATION 400; SCHEMA/NOT_CONFIGURED/CONFIG installation issue; DUPLICATE, SIMILAR, SNAPSHOT_LOCKED, LIMIT; CLOSED, EVENT_CHANGED, NOT_ELIGIBLE, REVERIFY, PIN, RECORDED; INTERNAL 500; OFFLINE/UPSTREAM 502; TIMEOUT 504; METHOD 405. Other domain validation errors map 400. GAS ContentService returns error codes in JSON, Proxy sets HTTP status. Frontend read retry (only selected transient errors), never automatically retry writes. Recheck receipt if network disconnects during check-in.
