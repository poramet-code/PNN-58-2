# TEST REPORT — PNN Attendance System 5.0 Cloudflare Edition

วันที่ทดสอบ: 25 ธันวาคม 2569 (Asia/Bangkok)  
Release 5.0.0 · Frontend build cfa5015cffee · GAS build cfa5058acade · Schema 5

## 1. ผลสรุป

**ผ่านการทดสอบในสภาพแวดล้อมท้องถิ่น 22 test cases** (20 unit/integration + 1 Workerd integration + 1 end-to-end Chromium ที่ตรวจหลายขั้นตอน) พร้อม Wrangler deploy dry-run สำเร็จและ performance benchmark. ไม่ได้ Deploy หรือเข้าถึง Google Sheets/Drive จริงของชมรม. รันบน emulator ของ Apps Script/Sheets/Drive/LockService และข้อมูลสมมติใน tests เท่านั้น

| Command | ผลล่าสุด |
|---|---|
| npm ci | ผ่าน ติดตั้งจาก package-lock.json |
| npm test | 20/20 PASS, 0 failed |
| npm run test:runtime | 1/1 PASS (compiled Wrangler bundle ผ่าน Miniflare/workerd, mock GAS) |
| npm run dry-run | PASS, Wrangler 4.54.0, assets binding ASSETS |
| npm run test:browser | 1/1 PASS, Chromium 158, 47.3 s (หลาย workflow และ 20 viewport/page combinations) |
| npm run test:performance | PASS; รายงาน 15 operation scenarios ใน tests/performance-results.json |
| Deploy production | ยังไม่ได้ทดสอบ — ต้องมี URL Apps Script/Worker secrets และ account จริง |

## 2. Coverage ที่ตรวจแล้ว

- [x] Syntax JavaScript และ Apps Script ทั้ง 3 .gs; manifest และ Wrangler config
- [x] Frontend / Worker / GAS version และ route allowlist 41 actions ตรงกัน
- [x] Apps Script fresh installation, setupSystem เรียกซ้ำไม่เพิ่มข้อมูลซ้ำ, สร้าง image folder, bootstrap Super Admin
- [x] Migration สำรองฐานข้อมูล mock, เพิ่ม missing columns, preserve extra columns, ตรวจ duplicate และ schema marker mismatch, can_correct, warning snapshot ย้อนหลัง
- [x] Cloudflare compiled Worker assets root, /admin, /list, /live และ .html canonical redirect; API ไม่พบได้ 404 JSON, ไม่มี fallback หน้า index
- [x] Same-origin / header validation, request method, secret, wrong version, upstream HTML/JSON/redirect/timeout failures; ไม่ส่ง session token/secret ข้าม redirect
- [x] Login, s3 proof legacy upgrade, exact proof จาก browser scrypt-js เทียบ Node scrypt (ทดสอบ UTF-8 ภาษาไทย), Cookie Secure/HttpOnly/SameSite=Strict, role boundaries, change password, revoke/expiry, lockout
- [x] เพิ่ม/แก้ไข/นำเข้าสมาชิก (CSV preview + commit), ฝ่าย, ป้องกันรหัสซ้ำและ formula injection
- [x] กิจกรรม, manual/auto, PIN, ticket expiration, eligibility/snapshot, save/check-in, duplicate receipt, early/late/closed, announcement dates
- [x] 12 concurrent proxy submissions ใน mock ที่ serialize GAS ตาม lock: Attendance 1 row, reference เดียว, รายการใหม่ 1 รายการ
- [x] Dashboard + 11 admin menus, report/filter, export CSV, registration roster, ข้อมูลส่วนบุคคลจำกัด, Live progression/QR
- [x] 3 branding images: upload transparent PNG ผ่าน Admin, resize 1800→1600px, preview, save metadata, logo/cover/background ผ่าน /media, เปลี่ยนโลโก้ version ใหม่, นำออกครบทั้ง 3, settings ไม่เปลี่ยนหาก ref ใหม่ไม่ถูกต้อง, ปฏิเสธ private/incorrect version
- [x] Cache media: request รอบสองจาก test cache ไม่เรียก GAS; รูป version ใหม่ cache miss/แสดงใหม่; old backend ref ไม่ผ่าน validation
- [x] Chromium responsive 4 pages × 5 widths: 360, 390, 768, 1024, 1440 px; horizontal overflow 0 px ทุกชุด, ไม่มี pageerror
- [x] ตรวจภาพหน้าจอ Admin desktop และหน้าเช็กชื่อ mobile จาก Chromium; UI Navy/Indigo/White/Gold, ฟอนต์ไทยและไอคอน local
- [x] Responsive/browser test ใช้ HTTPS localhost และ cookie จริง แต่ mock backend ไม่ใช่บริการ Google จริง

## 3. Performance benchmark (fixture 30 สมาชิก, 1 ฝ่าย, 1 กิจกรรม, 1 attendance)

จำนวน read/write คือ batch calls ใน service emulator ไม่ใช่เวลาหรือ quota ที่บริการจริงคิด. หนึ่ง operation ใช้ 1 API request ต่อรายการ. เปรียบเทียบกับ source 4.0 ที่ดาวน์โหลด: 15 scenarios มีจำนวน read/write และ response bytes เท่าเดิมเพราะ 4.0 ได้ optimize ไว้แล้ว; รุ่นใหม่ไม่ได้กล่าวอ้างว่าอ่าน Sheets น้อยลงใน operation เหล่านี้ สิ่งที่เพิ่มขึ้นจริงคือ static asset routing ที่ edge, cache รูปข้ามการเปิดหน้า/ข้ามผู้ใช้ใน PoP เดียว (ตาม TTL), client resize และไม่ทำ memory-hard KDF ที่ Cloudflare Worker

| Operation | API requests | Reads | Writes | Bytes (data only) |
|---|---:|---:|---:|---:|
| Import 30 | 1 | 5 | 2 | 2928 |
| Create activity | 1 | 5 | 2 | 45 |
| Select + snapshot 30 | 1 | 8 | 4 | 60 |
| Bootstrap cold | 1 | 5 | 0 | 1268 |
| Bootstrap poll unchanged | 1 | 0 | 0 | 104 |
| Lookup member | 1 | 4 | 0 | 383 |
| Check-in new | 1 | 6 | 2 | 227 |
| Repeat check-in | 1 | 5 | 0 | 226 |
| Live cold | 1 | 4 | 0 | 1309 |
| Live poll unchanged | 1 | 0 | 0 | 104 |
| Dashboard cold | 1 | 8 | 0 | 1996 |
| Dashboard unchanged | 1 | 2 | 0 | 110 |
| Report page 1 | 1 | 6 | 0 | 11700 |
| Bulk suspend 20 | 1 | 4 | 3 | 12 |
| Save 4 settings | 1 | 4 | 3 | 493 |

Public polling unchanged ส่งเพียง 104 bytes dataset response (ก่อน envelope) และ 0 sheet reads. Dashboard ยังคงอ่าน Admins/Sessions 2 ครั้งเพื่อยืนยันสิทธิ์จาก source จริง. ไม่ cache admin responses ที่ Cloudflare

## 4. ปัญหาที่พบและแก้จริงระหว่างพัฒนา

1. เดิม GitHub branch มี package build command ที่อ้าง build.cjs แต่ไฟล์ไม่อยู่ใน archive; รุ่นใหม่ยกเลิก build ที่ไม่จำเป็นและใช้ Wrangler deploy โดยตรง
2. เดิมใช้ hosting-specific function route; เปลี่ยนเป็น /api/* และ /media/* แบบ same-origin, Worker-first เฉพาะ route เหล่านี้
3. เดิมภาพถูกส่ง base64 ผ่าน API ทุก browser session; เพิ่ม versioned /media และ Cache API เฉพาะ public branding พร้อม upload compression ที่ browser
4. scrypt ใน Worker มีความเสี่ยงชน CPU 10 ms ของ Free tier; ใช้ local browser Web Worker ทำ scrypt และให้ Apps Script ตรวจ HMAC salt/pepper เดิม จึงคง work factor และรองรับ credential รุ่นเก่า. ไม่มี server-side KDF หนักใน Worker. Proof เป็น credential ไม่เก็บ/ไม่ log. การ compute ยังต้องใช้ CPU/RAM ที่เครื่องแอดมิน
5. การทดสอบ scrypt async ใน main thread ไม่ทัน timeout บางครั้ง จึงย้ายไป Dedicated Web Worker แล้วทดสอบ Chromium ซ้ำผ่าน
6. สภาพแวดล้อมทดสอบไม่สามารถรัน wrangler dev CLI ได้เนื่องจาก uv_interface_addresses; ใช้ Wrangler dry-run และ Miniflare/workerd ที่โหลด compiled bundle กับ config routing เดียวกันสำเร็จ
7. Chromium ที่ติดตั้งมาเสียและ CDN download ไม่สำเร็จ; ใช้ Chromium runtime จากแพ็กเกจ npm สำหรับการทดสอบเท่านั้น ไม่ได้เพิ่มเป็น production dependency
8. รายละเอียด live เพิ่ม description/จำนวนตรงเวลาและมาสาย, ปรับสี/outline และ remove unsupported arrow glyph หลังตรวจภาพหน้าจอ

## 5. สิ่งที่ยังต้องยืนยันหลัง Deploy

- Google OAuth scopes, ownership/permissions, Google Workspace อนุญาต web app Anyone, Google redirect/actual /exec; /api/health true
- Google Sheets จริง: ชนิด/รูปแบบ cell เก่า, headers, ID, AUTH_PEPPER เดิม, migration backup และ restore ใน Drive จริง
- อัปโหลด JPG/PNG/WebP บนมือถือแต่ละรุ่น (HEIC ไม่รองรับ), Drive permissions และ cache propagation ต่าง PoP; รูปเก่าอาจค้างใน cache สูงสุด 300s
- ความถูกต้องของการสแกน QR ด้วยกล้องจริงและโดเมน URL จริง, ผู้เข้าร่วมทดสอบพร้อมกันจริงตามจำนวนสูงสุดที่คาดไว้
- CPU/RAM/latency/quota ของ Workers Free และ Apps Script ภายใต้ load จริง โดยเฉพาะ export ขนาดใหญ่/รูปอัปโหลด; benchmark local ไม่แทน production load test
- ตรวจระบบความปลอดภัยแบบอิสระก่อนเก็บข้อมูลส่วนบุคคลจำนวนมาก. ไม่ใช่ penetration test เต็มรูปแบบ; API login และ PIN มี rate limit แบบ best-effort และ account lockout ตามที่ระบุ
- ทดสอบ Backup จริง, rollback deployment, session revoke, งานย้อนหลัง และรายชื่อฝ่าย/สมาชิกเดิม
- ไม่ได้ทดสอบการ deploy จริง ไม่มีการลบหรือแก้ไข repo/Google Sheets จริงของผู้ใช้

## 6. ข้อกำหนดการส่งมอบ

GitHub ZIP เป็น full replacement: public, src, google-apps-script, tests, scripts, wrangler.jsonc, package.json/lock, README และ report. ZIP Google Apps Script มีเพียง appsscript.json, Code.gs, Attendance.gs, Admin.gs จาก release เดียวกัน. ไม่รวม node_modules หรือ secrets, ไม่จำเป็นต้อง merge รุ่นเก่า. ควรสำรองรุ่น 4, แล้วติดตั้งรุ่น 5 บนสำเนาฐานข้อมูลก่อนเปลี่ยนระบบหลัก
