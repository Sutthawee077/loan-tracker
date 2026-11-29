# Project Specification: Loan Tracker Web App (SPA)

## 1. Objective
Build a single-page web application (SPA) for a lender to track personal loans, manage borrower records without page reloads, and receive automated notifications via LINE Official Account (LINE Messaging API).

## 2. Recommended Tech Stack
- **Frontend:** React + Vite + Tailwind CSS (Single-Page Application, Thai UI)
- **Backend:** Node.js + Express (REST API + LINE Messaging API integration)
- **Database:** PostgreSQL (compatible with Neon, Railway, or self-hosted Docker Postgres)
- **Auth:** Simple PIN Gate + JWT (`Authorization: Bearer <token>`)
- **Timezone:** Strictly `Asia/Bangkok` (UTC+7) across all date comparisons and scheduled jobs

## 3. Core Requirements (MVP)

### 3.1 Authentication & Security
- Protect the entire application with a PIN Gate screen before fetching or rendering any loan data.
- Validate PIN on the backend (`POST /api/auth/verify`) and issue a signed JWT for subsequent API calls.
- Protect the scheduled reminder trigger endpoint (`POST /api/jobs/daily-reminder`) with a shared secret header (`x-cron-secret`).
- Never hardcode credentials, tokens, PINs, or secrets. Store all sensitive values in `.env`.

### 3.2 Single-Page UI (Thai Language UI)
All features after authentication must operate on one single page with zero full-page reloads:
- **Summary Dashboard Bar (Top):**
  - Total active principal (`ยอดเงินต้นที่ปล่อยอยู่`)
  - Total pending receivable (`ยอดค้างรับรวม`)
  - Count of loans due today (`ครบกำหนดวันนี้`)
  - Count of overdue loans (`เกินกำหนด`)
- **Search & Filter Bar:**
  - Real-time search by borrower name (`ชื่อคนกู้`) or phone number (`เบอร์โทร`).
  - Status filter pills/dropdown: `ทั้งหมด`, `รอชำระ`, `ครบกำหนดวันนี้`, `เกินกำหนด`, `ปิดยอดแล้ว`.
- **Borrower Data Table:**
  - Required columns:
    1. `ชื่อคนกู้` (Borrower Name)
    2. `เบอร์โทร` (Phone — clickable `tel:` link)
    3. `คนค้ำ` (Guarantor Name)
    4. `เงินต้น` (Principal)
    5. `ดอกเบี้ย` (Interest)
    6. `ยอดรวมต้องคืน` (Total Amount — auto-calculated as `principal + interest`)
    7. `วันที่กู้` (Loan Date)
    8. `วันที่ต้องคืน` (Due Date)
    9. `สถานะ` (Status Badge)
  - Row highlighting: Highlight rows due today in yellow/amber and overdue rows in red.
  - Row quick actions: `แก้ไข` (Edit), `ลบ` (Delete with confirmation dialog), and `ปิดยอด` (Mark as Paid).
- **Add / Edit Modal:**
  - Triggered by a `+ เพิ่มคนกู้` button or row `แก้ไข` button on the same page.
  - Live-calculates and previews `ยอดรวมต้องคืน` as `เงินต้น` and `ดอกเบี้ย` are entered.
  - Submitting calls the API and updates the table and summary cards immediately without reloading.

### 3.3 LINE OA Notifications (LINE Messaging API)
1. **Immediate Notification (On Loan Created):**
   - Trigger: Right after successfully inserting a new loan record into the database.
   - Action: Send a Push Message (prefer Flex Message) to `LINE_TARGET_ID` (`userId` or `groupId`) containing borrower name, phone, guarantor, principal, interest, total amount, and due date.
   - Resilience: If LINE API fails, log the error clearly without losing the saved database record.
2. **Daily Due-Date Reminder (Scheduled Job):**
   - Schedule: Triggered daily at `08:00` strictly in `Asia/Bangkok` (UTC+7).
   - Mechanism: Expose `POST /api/jobs/daily-reminder` (protected by `CRON_SECRET`) so external schedulers (e.g., cron-job.org, GitHub Actions, or Railway Cron) can trigger it reliably even if the backend sleeps on free-tier hosting.
   - Query: Fetch all loans where `status !== 'PAID'` AND `due_date <= today (Asia/Bangkok)`.
   - Action: Aggregate all matching loans (clearly separating `ครบกำหนดวันนี้` and `เกินกำหนด`) into **ONE single summary Push Message** to conserve LINE OA message quota. Skip sending if 0 records match.

## 4. Data Model (`loans`)

| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | Primary Key | UUID or Serial/Auto-increment |
| `borrower_name` | VARCHAR(150) | NOT NULL |
| `phone` | VARCHAR(20) | NOT NULL (String to preserve leading zeros) |
| `guarantor_name` | VARCHAR(150) | NOT NULL |
| `principal` | DECIMAL(12,2) | NOT NULL, >= 0 |
| `interest` | DECIMAL(12,2) | NOT NULL, >= 0 |
| `total_amount` | DECIMAL(12,2) | NOT NULL, computed (`principal + interest`) |
| `loan_date` | DATE | NOT NULL (`YYYY-MM-DD`, Asia/Bangkok) |
| `due_date` | DATE | NOT NULL (`YYYY-MM-DD`, Asia/Bangkok) |
| `status` | VARCHAR(20) | NOT NULL, stored only as `'PENDING'` or `'PAID'` |
| `created_at` | TIMESTAMPTZ | Default `NOW()` |
| `updated_at` | TIMESTAMPTZ | Auto-updated on edit |

**Dynamic Status Computation Rule:**
Store only `'PENDING'` and `'PAID'` in the database to prevent stale states. Derive display status on the fly using the current date in `Asia/Bangkok`:
- If stored `status === 'PAID'` -> `ปิดยอดแล้ว` (`PAID`)
- Else if `due_date < today` -> `เกินกำหนด` (`OVERDUE`)
- Else if `due_date === today` -> `ครบกำหนดวันนี้` (`DUE_TODAY`)
- Else -> `รอชำระ` (`PENDING`)
