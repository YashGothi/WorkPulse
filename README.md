# WorkPulse — Daily Work Visibility, Activity Reporting & Accountability Platform

WorkPulse is a lightweight internal web application built with **Next.js (App Router, TypeScript, Tailwind CSS)** and **SQLite (`node:sqlite`)** for daily work visibility, activity reporting, schedule-aware compliance, and management insights — without task-heavy timesheets or employee surveillance.

---

## Key Features

### 1. Authentication, Role-Isolated SSO & Security
- **Start Screen**: Dedicated **Sign In**, **Sign Up**, **Forgot Password / Reset Password**, and **Microsoft Entra SSO** flows.
- **Strict Role-Based Portal Isolation**:
  - **Employee (`employee`)**: Employee Portal, Daily Work Log, and personal Flags & Alerts.
  - **Reporting Manager (`manager`)**: Manager Dashboard (direct reports only) and Flags & Alerts.
  - **HR / Admin (`hr_admin`)**: HR/Admin Dashboard, Flags & Alerts, and Settings & Audit *(isolated from Employee Portal/Daily Log tabs)*.
  - **CEO / Management (`ceo`)**: Executive Summary Dashboard and Flags & Alerts.
  - **System Admin (`sys_admin`)**: System Configuration, Rules, and Audit Trail.
- **Security**: Salted `scrypt` password hashing (`node:crypto`), constant-time verification (`timingSafeEqual`), and HMAC-SHA256 signed `HttpOnly` session cookies.

### 2. Employee Portal & Daily Work Log
- **Employee Homepage**: Profile, department, reporting manager, configured shift & timezone (`Asia/Kolkata`, `America/New_York`, flexible schedules), workday status, daily reporting status, pending follow-ups, flags with employee response, leave requests, and 14-day reporting history.
- **Daily Work Log**: Multi-entry activity composer across 17 configurable categories (Development, Testing, Internal/Customer Meetings, Customer Support, Deployment, Business Travel, Customer Site Visit, Events/Conferences, etc.), optional time/duration, meeting fields, external work advance declaration & post-activity outcome summaries, Daily Summary, Drafts, Submit, and Audit Trail.

### 3. Schedule-Aware Compliance, Flagging & Notifications
- **Zero Hardcoded Deadlines**: Calculates reporting windows, grace periods, reminder offsets, and escalation offsets per employee shift/timezone.
- **Leave & Holiday Handling**: Approved leave and configured holidays/non-working days suppress daily reporting; **pending leave does not**.
- **Automated Flagging & Alerts**: Detects missing logs, draft/incomplete logs, missing external summaries, and repeated non-compliance. Dispatches **Microsoft Teams DM** (primary) with automatic **Microsoft Outlook** fallback, deduplication, and reminder suppression upon submission.

### 4. SOLID Architecture
- **SRP**: Dedicated modules for password hashing (`src/lib/security/password.ts`), session tokens (`src/lib/security/session.ts`), RBAC policies (`src/lib/auth/rbac.ts`), repositories (`src/lib/repositories/`), and auth services (`src/lib/services/auth.service.ts`).
- **OCP / LSP**: Substitutable `INotificationChannel` implementations (`TeamsNotificationChannel`, `OutlookNotificationChannel`).
- **ISP / DIP**: Services depend on `IEmployeeRepository`, `INotificationChannel`, and `INotificationRepository` abstractions.

---

## Tech Stack
- **Frontend**: Next.js 16, React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend / Database**: Next.js Route Handlers + built-in `node:sqlite` (`data/workpulse.db`)
- **Testing**: Node.js built-in test runner (`node --experimental-strip-types --test`)

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests
npm test

# 3. Run development server
npm run dev
```

Open `http://localhost:3000` in your browser.
- You can **Sign Up** for a new account, **Sign In** with email & password *(seeded demo accounts use `WorkPulse@2026`)*, or use **Microsoft Entra SSO** to sign into any of the 5 seeded roles.

---

## Unit Tests
```bash
npm test
```
Covers:
- `password.test.ts` — Salted `scrypt` hashing, verification, and HMAC session token validation
- `rbac.test.ts` — Strict role-to-portal isolation and data access boundaries
- `auth.service.test.ts` — Signup, duplicate checks, login, SSO, and password reset flows
- `notification.dispatcher.test.ts` — Primary Teams delivery, deduplication, and Outlook fallback
- `schedule.test.ts` — Shift deadlines, timezone handling, approved vs. pending leave, holidays, and flexible schedules

---

## Production Environment Variables (Microsoft Entra ID & Graph)
```env
WORKPULSE_SESSION_SECRET=<strong-random-secret>
AZURE_AD_CLIENT_ID=<entra-app-client-id>
AZURE_AD_TENANT_ID=<entra-tenant-id>
AZURE_AD_CLIENT_SECRET=<entra-client-secret>
GRAPH_TEAMS_APP_ID=<teams-bot-or-graph-app-id>
GRAPH_MAIL_SENDER=<outlook-sender-address>
```
