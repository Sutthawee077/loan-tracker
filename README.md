# ระบบบันทึกและติดตามเงินกู้ (Loan Tracker SPA)

เว็บแอปพลิเคชันหน้าเดียว (SPA) สำหรับจัดการรายการปล่อยกู้ส่วนบุคคล พร้อมระบบล็อก PIN + JWT, การคำนวณสถานะแบบเรียลไทม์ตามเวลา `Asia/Bangkok` (UTC+7) และการแจ้งเตือนผ่าน LINE Official Account (LINE Messaging API)

## โหมดทดลองใช้งาน (Demo Mode)

เมื่อตั้งค่า `DEMO_MODE=true` ใน `.env` ระบบจะทำงานได้ทันทีโดยไม่ต้องติดตั้ง PostgreSQL หรือเชื่อมต่อ LINE OA จริง:
- ข้อมูลจำลองถูกบันทึกไว้ที่ `backend/data/demo-loans.json` (สร้างอัตโนมัติ 7 รายการที่มีสถานะครบทั้ง `เกินกำหนด`, `ครบกำหนดวันนี้`, `รอชำระ`, `ปิดยอดแล้ว`)
- มีหน้าต่าง **ดูตัวอย่าง LINE OA** ในแอปเพื่อแสดง Flex Message ที่ระบบสร้างขึ้นจริง และจำลองการส่งแจ้งเตือนรอบ `08:00 น.`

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

## การเชื่อมต่อ PostgreSQL และ LINE OA จริง

1. สร้างฐานข้อมูล PostgreSQL (เช่น Neon, Railway หรือ Docker Postgres) แล้วรันสคริปต์สร้างตารางใน `backend/sql/schema.sql`
2. แก้ไข `.env`:
   - ตั้ง `DEMO_MODE=false`
   - ใส่ `DATABASE_URL=postgresql://...`
   - ใส่ `LINE_CHANNEL_ACCESS_TOKEN` และ `LINE_TARGET_ID` (`userId` หรือ `groupId`)
   - เปลี่ยน `APP_PIN`, `JWT_SECRET`, `CRON_SECRET` เป็นค่าจริงสำหรับใช้งาน
3. ตั้งค่า Cron ภายนอก (เช่น cron-job.org, GitHub Actions หรือ Railway Cron) ให้ยิงคำขอเวลา `08:00` น. (`Asia/Bangkok`):
   - **Method:** `POST`
   - **URL:** `https://<your-domain>/api/jobs/daily-reminder`
   - **Header:** `x-cron-secret: <ค่า CRON_SECRET ใน .env>`

## การเปิด Static Demo บน GitHub Pages

โปรเจกต์มี GitHub Actions Workflow ([.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)) สำหรับ build หน้าเว็บในโหมดทดลองบนเบราว์เซอร์ (`localStorage`):
1. ไปที่ GitHub Repository → **Settings** → **Pages**
2. ตรง **Build and deployment → Source** เลือก **GitHub Actions**
3. เมื่อ push โค้ดขึ้น `main` เว็บจะเปิดได้ที่ `https://sutthawee077.github.io/loan-tracker/` (PIN ทดลอง: `123456`)
