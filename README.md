# ระบบบันทึกและติดตามเงินกู้ (Loan Tracker SPA)

เว็บแอปพลิเคชันหน้าเดียว (SPA) สำหรับจัดการรายการปล่อยกู้ส่วนบุคคล พร้อมระบบล็อก PIN + JWT, การคำนวณสถานะแบบเรียลไทม์ตามเวลา `Asia/Bangkok` (UTC+7) และการแจ้งเตือนผ่าน LINE Official Account (LINE Messaging API)

## โหมดทดลองใช้งาน (Demo Mode)

เมื่อตั้งค่า `DEMO_MODE=true` ใน `.env` ระบบจะทำงานได้ทันทีโดยไม่ต้องติดตั้ง PostgreSQL หรือเชื่อมต่อ LINE OA จริง:
- ข้อมูลจำลองถูกบันทึกไว้ที่ `backend/data/demo-loans.json` (สร้างอัตโนมัติ 7 รายการที่มีสถานะครบทั้ง `เกินกำหนด`, `ครบกำหนดวันนี้`, `ล่วงหน้า 1 วัน`, `รอชำระ`, `ปิดยอดแล้ว`)
- มีหน้าต่าง **ดูตัวอย่าง LINE OA** ในแอปเพื่อแสดง Flex Message ที่ระบบสร้างขึ้นจริง และจำลองการส่งแจ้งเตือนรอบเช้า `08:00 น.` และรอบเย็น `18:00 น.`

### การรันโปรเจกต์

1. ติดตั้งแพ็กเกจ:
   ```bash
   npm run install:all
   ```
2. Build Frontend และรัน Server (พอร์ต `4000`):
   ```bash
   npm run build:frontend
   npm start
   ```
   จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:4000` (PIN เริ่มต้นใน `.env` คือค่าของ `APP_PIN`)

3. หรือรันโหมดพัฒนาแยก Frontend / Backend:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

## การขึ้น Production บน Vercel + Neon Postgres + LINE OA

1. **เชื่อมต่อ Vercel + Neon Postgres**
   - Import repository นี้ใน Vercel Dashboard (ระบบจะอ่านค่า build และ Vercel Schedules จาก `vercel.json` ให้อัตโนมัติ)
   - ในหน้า Vercel Project ไปที่ **Storage / Integrations** แล้วเพิ่ม **Neon** (Vercel จะสร้าง `DATABASE_URL` / `POSTGRES_URL` ให้โดยอัตโนมัติ และตารางใน `backend/sql/schema.sql` จะถูกสร้างให้เองเมื่อเริ่มทำงาน)
2. **ตั้งค่า LINE OA (แจ้งเตือนแชทส่วนตัว 2 รอบต่อวัน + ล่วงหน้า 1 วัน)**
   - สร้าง LINE Official Account และเปิด **Messaging API**
   - ใน **LINE Developers Console**:
     - แท็บ **Basic settings**: คัดลอกค่า **Your user ID** (ขึ้นต้นด้วย `U...`) เพื่อใช้เป็น `LINE_TARGET_ID` *(หรือหากสร้างด้วย Gmail ใหม่และยังไม่เห็น user ID ของ LINE ส่วนตัว ให้ตั้งค่า `LINE_WEBHOOK_ID_HELPER=true` + `LINE_CHANNEL_SECRET` ชั่วคราว แล้วใส่ Webhook URL เป็น `https://<domain>/api/jobs/line-webhook` จากนั้นแอดเพื่อนแล้วพิมพ์ `id` บอทจะตอบ `LINE_TARGET_ID` ให้ทันที และปิดกลับเป็น `false` หลังได้ ID แล้ว)*
     - แท็บ **Messaging API**: กด Issue **Channel access token (long-lived)** เพื่อใช้เป็น `LINE_CHANNEL_ACCESS_TOKEN`
     - แนะนำให้ปิด Auto-reply message ใน LINE OA Manager
   - ระบบตั้งเวลาด้วย **Vercel Schedules** (`vercel.json`) ยิงแจ้งเตือนเข้าแชทส่วนตัวอัตโนมัติวันละ 2 รอบตามเวลาไทย (`Asia/Bangkok`):
     - `08:00 น.` (`morning-reminder`) และ `18:00 น.` (`evening-reminder`)
     - รวม 3 หมวดในข้อความเดียว: **เกินกำหนด + ครบกำหนดวันนี้ + ครบกำหนดพรุ่งนี้ (ล่วงหน้า 1 วัน)**
     - *หมายเหตุ: แผนฟรี (Vercel Hobby) มี jitter ±ไม่เกิน 15 นาที (ส่งช่วง 08:00–08:15 น. และ 18:00–18:15 น.)*
3. **ตั้ง Environment Variables บน Vercel (Production)**
   - `NODE_ENV=production`
   - `DEMO_MODE=false`
   - `APP_PIN=<รหัส PIN จริง>` (มีระบบจำกัดการเดารหัสผิดเกิน 8 ครั้งใน 15 นาที และสามารถเปิดใช้งาน **สแกนหน้า / ลายนิ้วมือ (Passkey / WebAuthn)** เพิ่มจากปุ่ม **สแกนหน้า** บนแถบด้านบนได้ทันทีหลังเข้าสู่ระบบ)
   - `JWT_SECRET=<สตริงสุ่ม 32+ ตัวอักษร>`
   - `LINE_CHANNEL_ACCESS_TOKEN=<Token จาก LINE Developers>`
   - `LINE_TARGET_ID=<Your user ID จาก Basic settings>`
   - `LINE_NOTIFY_ON_CREATE=false` (ค่าเริ่มต้นคือปิดการส่งตอนเพิ่มรายการ เพื่อให้แจ้งเตือนเฉพาะสรุปรอบ 08:00 / 18:00 น.)

## การเปิด Static Demo บน GitHub Pages

โปรเจกต์มี GitHub Actions Workflow ([.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)) สำหรับ build หน้าเว็บในโหมดทดลองบนเบราว์เซอร์ (`localStorage`):
1. ไปที่ GitHub Repository → **Settings** → **Pages**
2. ตรง **Build and deployment → Source** เลือก **GitHub Actions**
3. เมื่อ push โค้ดขึ้น `main` เว็บจะเปิดได้ที่ `https://sutthawee077.github.io/loan-tracker/` (PIN ทดลอง: `123456`)
