import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "./security/password.ts";

let dbInstance: DatabaseSync | null = null;

function getDbPath(): string {
  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "workpulse.db");
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const db = new DatabaseSync(getDbPath());
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initSchema(db);
  seedDatabase(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      head_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      working_days TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
      reporting_window_minutes INTEGER NOT NULL DEFAULT 90,
      grace_period_minutes INTEGER NOT NULL DEFAULT 30,
      reminder_offset_minutes INTEGER NOT NULL DEFAULT 0,
      escalation_offset_minutes INTEGER NOT NULL DEFAULT 180,
      external_submission_window_hours INTEGER NOT NULL DEFAULT 48
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      employee_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      entra_oid TEXT,
      role TEXT NOT NULL CHECK (role IN ('employee','manager','hr_admin','ceo','sys_admin')),
      department_id TEXT NOT NULL REFERENCES departments(id),
      manager_id TEXT REFERENCES employees(id),
      shift_id TEXT NOT NULL REFERENCES shifts(id),
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      flexible_schedule INTEGER NOT NULL DEFAULT 0,
      custom_start_time TEXT,
      custom_end_time TEXT,
      custom_working_days TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      group_type TEXT NOT NULL DEFAULT 'work',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS workday_statuses (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      suppresses_daily_log INTEGER NOT NULL DEFAULT 0,
      requires_external_summary INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      name TEXT NOT NULL,
      department_id TEXT REFERENCES departments(id),
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending','approved','rejected')),
      source TEXT NOT NULL DEFAULT 'manual',
      reason TEXT NOT NULL DEFAULT '',
      approved_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_logs (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      log_date TEXT NOT NULL,
      workday_status_code TEXT NOT NULL DEFAULT 'regular',
      workday_status_state TEXT NOT NULL DEFAULT 'declared' CHECK (workday_status_state IN ('declared','approved','verified')),
      submission_status TEXT NOT NULL DEFAULT 'draft' CHECK (submission_status IN ('draft','submitted')),
      work_completed TEXT NOT NULL DEFAULT '',
      work_in_progress TEXT NOT NULL DEFAULT '',
      pending_work TEXT NOT NULL DEFAULT '',
      blockers TEXT NOT NULL DEFAULT '',
      dependencies TEXT NOT NULL DEFAULT '',
      follow_ups_summary TEXT NOT NULL DEFAULT '',
      tomorrows_priorities TEXT NOT NULL DEFAULT '',
      submitted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(employee_id, log_date)
    );

    CREATE TABLE IF NOT EXISTS activity_entries (
      id TEXT PRIMARY KEY,
      daily_log_id TEXT NOT NULL REFERENCES daily_logs(id) ON DELETE CASCADE,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      log_date TEXT NOT NULL,
      category_id TEXT NOT NULL REFERENCES activity_categories(id),
      category_name TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      customer_project_event TEXT NOT NULL DEFAULT '',
      start_time TEXT NOT NULL DEFAULT '',
      end_time TEXT NOT NULL DEFAULT '',
      duration_minutes INTEGER,
      status TEXT NOT NULL DEFAULT 'Completed',
      deliverable_outcome TEXT NOT NULL DEFAULT '',
      follow_up_required INTEGER NOT NULL DEFAULT 0,
      follow_up_details TEXT NOT NULL DEFAULT '',
      follow_up_status TEXT NOT NULL DEFAULT 'open' CHECK (follow_up_status IN ('open','completed')),
      attachment_link TEXT NOT NULL DEFAULT '',
      meeting_type TEXT NOT NULL DEFAULT '',
      participants_team TEXT NOT NULL DEFAULT '',
      external_type TEXT,
      external_metadata TEXT,
      external_declared_in_advance INTEGER NOT NULL DEFAULT 0,
      external_summary_completed INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS flags (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      flag_date TEXT NOT NULL,
      flag_type TEXT NOT NULL,
      reason TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','notified','acknowledged','resolved','escalated')),
      notification_status TEXT NOT NULL DEFAULT 'pending',
      employee_response TEXT NOT NULL DEFAULT '',
      manager_follow_up TEXT NOT NULL DEFAULT '',
      resolution_note TEXT NOT NULL DEFAULT '',
      resolved_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS flag_history (
      id TEXT PRIMARY KEY,
      flag_id TEXT NOT NULL REFERENCES flags(id) ON DELETE CASCADE,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES employees(id),
      recipient_name TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      notification_type TEXT NOT NULL,
      channel TEXT NOT NULL CHECK (channel IN ('teams_dm','outlook_email')),
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'sent' CHECK (delivery_status IN ('sent','failed','suppressed')),
      failure_reason TEXT,
      related_flag_id TEXT,
      dedup_key TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      changes_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_rules (
      id TEXT PRIMARY KEY,
      rule_key TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      channel_primary TEXT NOT NULL DEFAULT 'teams_dm',
      channel_backup TEXT NOT NULL DEFAULT 'outlook_email',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      repeated_threshold_days INTEGER NOT NULL DEFAULT 3,
      config_json TEXT NOT NULL DEFAULT '{}'
    );
  `);

  const empCols = db.prepare("PRAGMA table_info(employees)").all() as Array<{ name: string }>;
  if (!empCols.some((c) => c.name === "password_hash")) {
    db.exec("ALTER TABLE employees ADD COLUMN password_hash TEXT;");
  }
}

function formatDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function seedDatabase(db: DatabaseSync): void {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM departments").get() as { cnt: number };
  if (countRow.cnt > 0) {
    // Ensure any seeded employees without password_hash get default demo password
    const missingPwd = db
      .prepare("SELECT id FROM employees WHERE password_hash IS NULL")
      .all() as Array<{ id: string }>;
    if (missingPwd.length > 0) {
      const defaultHash = hashPassword("WorkPulse@2026");
      const stmt = db.prepare("UPDATE employees SET password_hash = ? WHERE id = ?");
      for (const row of missingPwd) stmt.run(defaultHash, row.id);
    }
    return;
  }

  // Departments
  const insertDept = db.prepare("INSERT INTO departments (id, name, head_name) VALUES (?, ?, ?)");
  insertDept.run("dept_eng", "Engineering", "Aarav Mehta");
  insertDept.run("dept_cs", "Customer Success & Deployments", "Priya Nair");
  insertDept.run("dept_sales", "Enterprise Sales", "Rohan Kulkarni");
  insertDept.run("dept_hr", "People Operations & HR", "Neha Sharma");
  insertDept.run("dept_exec", "Executive Leadership", "Vikramaditya Rao");

  // Shifts
  const insertShift = db.prepare(`
    INSERT INTO shifts (
      id, name, start_time, end_time, timezone, working_days,
      reporting_window_minutes, grace_period_minutes, reminder_offset_minutes,
      escalation_offset_minutes, external_submission_window_hours
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertShift.run("shift_ist_day", "IST Day Shift (09:30 - 18:30)", "09:30", "18:30", "Asia/Kolkata", "[1,2,3,4,5]", 90, 30, 0, 180, 48);
  insertShift.run("shift_ist_late", "IST UK/EU Overlap (13:00 - 22:00)", "13:00", "22:00", "Asia/Kolkata", "[1,2,3,4,5]", 90, 30, 0, 180, 48);
  insertShift.run("shift_us_est", "US East Support (18:30 - 03:30 IST)", "09:00", "18:00", "America/New_York", "[1,2,3,4,5]", 90, 45, 15, 240, 72);
  insertShift.run("shift_weekend", "Weekend Support (Wed-Sun)", "10:00", "19:00", "Asia/Kolkata", "[0,3,4,5,6]", 120, 30, 0, 180, 48);

  // Employees (5 roles + team members)
  const insertEmp = db.prepare(`
    INSERT INTO employees (
      id, employee_code, name, email, entra_oid, role, department_id, manager_id,
      shift_id, timezone, flexible_schedule, custom_start_time, custom_end_time, custom_working_days, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEmp.run("emp_ceo", "WP-001", "Vikramaditya Rao", "vikram.rao@workpulse.io", "oid-ceo-001", "ceo", "dept_exec", null, "shift_ist_day", "Asia/Kolkata", 1, null, null, null, "active");
  insertEmp.run("emp_hr", "WP-002", "Neha Sharma", "neha.sharma@workpulse.io", "oid-hr-002", "hr_admin", "dept_hr", "emp_ceo", "shift_ist_day", "Asia/Kolkata", 0, null, null, null, "active");
  insertEmp.run("emp_sys", "WP-003", "Siddharth Iyer", "siddharth.iyer@workpulse.io", "oid-sys-003", "sys_admin", "dept_eng", "emp_ceo", "shift_ist_day", "Asia/Kolkata", 0, null, null, null, "active");
  insertEmp.run("emp_mgr_eng", "WP-004", "Aarav Mehta", "aarav.mehta@workpulse.io", "oid-mgr-004", "manager", "dept_eng", "emp_ceo", "shift_ist_day", "Asia/Kolkata", 0, null, null, null, "active");
  insertEmp.run("emp_mgr_cs", "WP-005", "Priya Nair", "priya.nair@workpulse.io", "oid-mgr-005", "manager", "dept_cs", "emp_ceo", "shift_ist_late", "Asia/Kolkata", 0, null, null, null, "active");

  insertEmp.run("emp_dev_1", "WP-101", "Ananya Deshmukh", "ananya.d@workpulse.io", "oid-emp-101", "employee", "dept_eng", "emp_mgr_eng", "shift_ist_day", "Asia/Kolkata", 0, null, null, null, "active");
  insertEmp.run("emp_dev_2", "WP-102", "Kabir Verma", "kabir.v@workpulse.io", "oid-emp-102", "employee", "dept_eng", "emp_mgr_eng", "shift_ist_day", "Asia/Kolkata", 1, "10:30", "19:30", null, "active");
  insertEmp.run("emp_cs_1", "WP-103", "Meera Krishnan", "meera.k@workpulse.io", "oid-emp-103", "employee", "dept_cs", "emp_mgr_cs", "shift_ist_late", "Asia/Kolkata", 0, null, null, null, "active");
  insertEmp.run("emp_cs_2", "WP-104", "Devansh Patel", "devansh.p@workpulse.io", "oid-emp-104", "employee", "dept_cs", "emp_mgr_cs", "shift_weekend", "Asia/Kolkata", 0, null, null, null, "active");
  insertEmp.run("emp_sales_1", "WP-105", "Rohan Kulkarni", "rohan.k@workpulse.io", "oid-emp-105", "employee", "dept_sales", "emp_ceo", "shift_us_est", "America/New_York", 0, null, null, null, "active");

  // 17 Activity Categories
  const categories: Array<[string, string, string, number]> = [
    ["cat_proj", "Project / Technical Work", "work", 1],
    ["cat_dev", "Development", "work", 2],
    ["cat_test", "Testing", "work", 3],
    ["cat_res", "Research", "work", 4],
    ["cat_doc", "Documentation", "work", 5],
    ["cat_int_mtg", "Internal Meetings", "meeting", 6],
    ["cat_cust_mtg", "Customer Meetings", "meeting", 7],
    ["cat_cust_call", "Customer Calls / Interactions", "meeting", 8],
    ["cat_support", "Customer Support", "support", 9],
    ["cat_deploy", "Deployment", "external", 10],
    ["cat_trouble", "Troubleshooting / Issue Resolution", "support", 11],
    ["cat_travel", "Business Travel", "external", 12],
    ["cat_site", "Customer Site Visit", "external", 13],
    ["cat_event", "Event / Conference / Exhibition", "external", 14],
    ["cat_train", "Training / Learning", "other", 15],
    ["cat_admin", "Administrative / Operational Work", "other", 16],
    ["cat_other", "Other Work", "other", 17],
  ];
  const insertCat = db.prepare("INSERT INTO activity_categories (id, name, group_type, is_active, sort_order) VALUES (?, ?, ?, 1, ?)");
  for (const c of categories) insertCat.run(c[0], c[1], c[2], c[3]);

  // 8 Workday Statuses
  const statuses: Array<[string, string, string, number, number]> = [
    ["ws_reg", "regular", "Regular Working Day", 0, 0],
    ["ws_visit", "customer_visit", "Customer Visit / On-site Work", 0, 1],
    ["ws_travel", "business_travel", "Business Travel", 0, 1],
    ["ws_deploy", "deployment_support", "Deployment / Customer Support", 0, 1],
    ["ws_event", "event_conference", "Event / Conference", 0, 1],
    ["ws_leave", "leave", "Leave", 1, 0],
    ["ws_holiday", "holiday", "Holiday / Non-working Day", 1, 0],
    ["ws_other", "other", "Other Work Arrangement", 0, 0],
  ];
  const insertWs = db.prepare("INSERT INTO workday_statuses (id, code, label, suppresses_daily_log, requires_external_summary, is_active) VALUES (?, ?, ?, ?, ?, 1)");
  for (const s of statuses) insertWs.run(s[0], s[1], s[2], s[3], s[4]);

  // Holidays
  const insertHol = db.prepare("INSERT INTO holidays (id, date, name, department_id, is_active) VALUES (?, ?, ?, ?, 1)");
  insertHol.run("hol_1", formatDateOffset(5), "Company Foundation Day", null);
  insertHol.run("hol_2", "2026-12-25", "Christmas Day", null);

  // Leave Requests (one approved, one pending)
  const insertLeave = db.prepare(`
    INSERT INTO leave_requests (id, employee_id, start_date, end_date, leave_type, approval_status, source, reason, approved_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertLeave.run("lv_1", "emp_cs_2", formatDateOffset(0), formatDateOffset(0), "Casual Leave", "pending", "hrms_sync", "Family appointment (Pending approval)", null);
  insertLeave.run("lv_2", "emp_dev_2", formatDateOffset(-2), formatDateOffset(-2), "Sick Leave", "approved", "hrms_sync", "Medical rest", "emp_mgr_eng");

  // Notification Rules
  const insertRule = db.prepare(`
    INSERT INTO notification_rules (id, rule_key, name, channel_primary, channel_backup, is_enabled, repeated_threshold_days, config_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertRule.run("rule_daily", "daily_reminder", "Daily Work Log Reminder", "teams_dm", "outlook_email", 1, 3, JSON.stringify({ suppressIfSubmitted: true }));
  insertRule.run("rule_missing", "missing_report", "Missing Daily Report Alert", "teams_dm", "outlook_email", 1, 3, JSON.stringify({ suppressIfSubmitted: true }));
  insertRule.run("rule_incomplete", "incomplete_report", "Incomplete Daily Report Reminder", "teams_dm", "outlook_email", 1, 3, JSON.stringify({}));
  insertRule.run("rule_followup", "follow_up_reminder", "Pending Follow-up Reminder", "teams_dm", "outlook_email", 1, 3, JSON.stringify({}));
  insertRule.run("rule_escalation", "manager_escalation", "Repeated Non-Compliance Escalation", "teams_dm", "outlook_email", 1, 3, JSON.stringify({ escalateToManager: true, escalateToHR: true }));
  insertRule.run("rule_external", "external_summary", "External Activity Summary Reminder", "teams_dm", "outlook_email", 1, 3, JSON.stringify({}));

  // Historical & Today Daily Logs
  const today = formatDateOffset(0);
  const yesterday = formatDateOffset(-1);
  const twoDaysAgo = formatDateOffset(-2);
  const threeDaysAgo = formatDateOffset(-3);

  const insertLog = db.prepare(`
    INSERT INTO daily_logs (
      id, employee_id, log_date, workday_status_code, workday_status_state, submission_status,
      work_completed, work_in_progress, pending_work, blockers, dependencies, follow_ups_summary,
      tomorrows_priorities, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Ananya: Today draft, yesterday + 2 days ago + 3 days ago submitted
  insertLog.run("log_ananya_0", "emp_dev_1", today, "regular", "declared", "draft",
    "Completed OAuth token refresh middleware and API validation",
    "Building compliance filter export endpoint",
    "Unit tests for timezone edge cases",
    "", "Waiting on QA staging DB credentials", "Share API spec with Meera", "Finish export endpoint tests", null);

  insertLog.run("log_ananya_1", "emp_dev_1", yesterday, "regular", "verified", "submitted",
    "Shipped schedule-aware deadline calculator and Shift Config UI",
    "OAuth middleware refactor",
    "Export CSV endpoint",
    "", "", "Follow up with Aarav on Entra ID tenant secret", "Complete OAuth middleware", `${yesterday}T18:45:00+05:30`);

  insertLog.run("log_ananya_2", "emp_dev_1", twoDaysAgo, "regular", "verified", "submitted",
    "Database schema migration for activity categories and audit trail",
    "Schedule calculator",
    "Shift config validation",
    "Staging Redis timeout during load test", "Infra team", "Verify Redis timeout fix", "Schedule calculator", `${twoDaysAgo}T18:30:00+05:30`);

  insertLog.run("log_ananya_3", "emp_dev_1", threeDaysAgo, "regular", "verified", "submitted",
    "Implemented Employee Portal summary cards",
    "Audit trail middleware",
    "Category filtering",
    "", "", "", "Audit trail middleware", `${threeDaysAgo}T18:20:00+05:30`);

  // Kabir: Today submitted, yesterday submitted, 2 days ago approved leave
  insertLog.run("log_kabir_0", "emp_dev_2", today, "regular", "declared", "submitted",
    "Optimized SQL query for weekly department aggregation",
    "Dashboard chart responsiveness on mobile",
    "Add pagination to historical logs",
    "", "", "", "Mobile responsiveness polish", `${today}T17:10:00+05:30`);

  insertLog.run("log_kabir_1", "emp_dev_2", yesterday, "regular", "verified", "submitted",
    "Reviewed PRs for notification deduplication",
    "Weekly aggregation query",
    "Historical log pagination",
    "", "", "", "Finish aggregation query", `${yesterday}T19:15:00+05:30`);

  // Meera: Today customer visit (external work declared), yesterday deployment submitted
  insertLog.run("log_meera_0", "emp_cs_1", today, "customer_visit", "approved", "draft",
    "On-site kickoff with FinCore India for Q4 rollout",
    "Collecting SSO configuration requirements",
    "Post-visit detailed outcome summary",
    "Customer IT firewall blocking port 443 outbound from test VM", "FinCore Network Team", "Send firewall allowlist doc to FinCore IT", "Follow up on firewall ticket", null);

  insertLog.run("log_meera_1", "emp_cs_1", yesterday, "deployment_support", "verified", "submitted",
    "Completed production v2.4 deployment for Apex Logistics",
    "Post-deployment health monitoring",
    "Sign-off email from Apex CTO",
    "", "", "Confirm 24h stability metrics with Apex", "On-site visit at FinCore", `${yesterday}T21:50:00+05:30`);

  // Rohan: Business travel yesterday (submitted)
  insertLog.run("log_rohan_1", "emp_sales_1", yesterday, "business_travel", "approved", "submitted",
    "Attended SaaS Enterprise Summit in Bengaluru & met 4 prospect CIOs",
    "Drafting follow-up proposals",
    "Send pricing deck to Horizon Health",
    "", "", "Schedule technical demo with Horizon Health", "Follow-up calls", `${yesterday}T18:10:00-05:00`);

  // Activity Entries
  const insertEntry = db.prepare(`
    INSERT INTO activity_entries (
      id, daily_log_id, employee_id, log_date, category_id, category_name, title, description,
      customer_project_event, start_time, end_time, duration_minutes, status, deliverable_outcome,
      follow_up_required, follow_up_details, follow_up_status, attachment_link, meeting_type,
      participants_team, external_type, external_metadata, external_declared_in_advance, external_summary_completed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEntry.run("act_1", "log_ananya_0", "emp_dev_1", today, "cat_dev", "Development",
    "OAuth Token Refresh & Session Guard", "Implemented sliding session refresh and role check helpers.",
    "WorkPulse Core", "09:45", "13:00", 195, "Completed", "Merged PR #142",
    0, "", "open", "https://github.com/workpulse/core/pull/142", "", "", null, null, 0, 1);

  insertEntry.run("act_2", "log_ananya_0", "emp_dev_1", today, "cat_int_mtg", "Internal Meetings",
    "Engineering Daily Stand-up", "Synced on sprint blockers and deployment timeline.",
    "WorkPulse Core", "14:00", "14:30", 30, "Completed", "Aligned on release cut-off",
    1, "Share API spec with Meera before 5 PM", "open", "", "Stand-up", "Backend & CS Teams", null, null, 0, 1);

  insertEntry.run("act_3", "log_ananya_1", "emp_dev_1", yesterday, "cat_dev", "Development",
    "Schedule-Aware Deadline Engine", "Built shift window & grace period calculator with Asia/Kolkata timezone support.",
    "WorkPulse Core", "10:00", "16:30", 390, "Completed", "All 12 unit tests passing",
    1, "Follow up with Aarav on Entra ID tenant secret", "open", "", "", "", null, null, 0, 1);

  insertEntry.run("act_4", "log_kabir_0", "emp_dev_2", today, "cat_dev", "Development",
    "Weekly Aggregation Query Optimization", "Indexed log_date and department_id lookups.",
    "WorkPulse Analytics", "10:30", "14:00", 210, "Completed", "Query latency reduced from 420ms to 38ms",
    0, "", "open", "", "", "", null, null, 0, 1);

  insertEntry.run("act_5", "log_meera_0", "emp_cs_1", today, "cat_site", "Customer Site Visit",
    "FinCore India On-Site Rollout Kickoff", "On-site architecture & SSO onboarding workshop at FinCore BKC office.",
    "FinCore India", "13:30", "17:30", 240, "In Progress", "SSO checklist signed off; firewall ticket raised",
    1, "Send firewall allowlist doc to FinCore IT", "open", "", "Customer Workshop", "FinCore IT & CS",
    "customer_visit", JSON.stringify({ customer_site: "FinCore India - Mumbai BKC", purpose: "Q4 Rollout Kickoff" }), 1, 0);

  insertEntry.run("act_6", "log_meera_1", "emp_cs_1", yesterday, "cat_deploy", "Deployment",
    "Apex Logistics Production v2.4 Deployment", "Executed zero-downtime upgrade and verified telemetry.",
    "Apex Logistics", "18:00", "21:30", 210, "Completed", "Production healthy, 0 rollbacks",
    1, "Confirm 24h stability metrics with Apex", "open", "", "", "",
    "deployment", JSON.stringify({ customer_site: "Apex Logistics Prod", deployment_activity: "v2.4 Release" }), 1, 1);

  insertEntry.run("act_7", "log_rohan_1", "emp_sales_1", yesterday, "cat_travel", "Business Travel",
    "SaaS Enterprise Summit Bengaluru", "Met 4 enterprise prospects and delivered WorkPulse live walkthrough.",
    "SaaS Enterprise Summit", "09:00", "17:30", 510, "Completed", "2 qualified enterprise POCs",
    1, "Schedule technical demo with Horizon Health", "open", "", "Customer Meetings", "4 Prospect CIOs",
    "travel", JSON.stringify({ destination: "Bengaluru", travel_dates: `${yesterday}`, purpose: "Enterprise Summit & Prospect Meetings" }), 1, 1);

  // Flags & Flag History
  const insertFlag = db.prepare(`
    INSERT INTO flags (
      id, employee_id, flag_date, flag_type, reason, severity, status,
      notification_status, employee_response, manager_follow_up, resolution_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertFlag.run("flg_1", "emp_cs_2", yesterday, "daily_log_missing",
    "Daily Work Log not submitted within shift window + grace period (Weekend Support shift).",
    "high", "notified", "Teams DM + Outlook sent", "", "", "");

  insertFlag.run("flg_2", "emp_cs_2", twoDaysAgo, "repeated_non_compliance",
    "2nd consecutive missing Daily Work Log without approved leave.",
    "high", "escalated", "Escalated to Priya Nair", "Was handling urgent weekend ticket; will backfill today.", "Discussed in 1:1, awaiting backfill.", "");

  insertFlag.run("flg_3", "emp_meera_0", today, "missing_external_summary",
    "Customer Site Visit declared for FinCore India; detailed outcome summary pending within 48h window.",
    "medium", "open", "Pending reminder", "", "", "");

  insertFlag.run("flg_4", "emp_ananya_1", yesterday, "pending_follow_up",
    "Open follow-up item: Follow up with Aarav on Entra ID tenant secret.",
    "low", "acknowledged", "Teams DM sent", "Pinged Aarav on Teams; waiting on Azure portal access.", "", "");

  const insertFlagHist = db.prepare(`
    INSERT INTO flag_history (id, flag_id, actor_id, actor_name, action, from_status, to_status, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertFlagHist.run("fh_1", "flg_1", "system", "WorkPulse Automation", "flag_created", null, "open", "Auto-detected missing log after shift grace period.");
  insertFlagHist.run("fh_2", "flg_1", "system", "WorkPulse Automation", "notification_sent", "open", "notified", "Sent Teams DM and Outlook backup.");
  insertFlagHist.run("fh_3", "flg_2", "system", "WorkPulse Automation", "escalated", "notified", "escalated", "Escalated to Reporting Manager Priya Nair.");

  // Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (
      id, recipient_id, recipient_name, recipient_email, notification_type, channel,
      subject, message, delivery_status, failure_reason, related_flag_id, dedup_key
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertNotif.run("notif_1", "emp_cs_2", "Devansh Patel", "devansh.p@workpulse.io", "missing_report", "teams_dm",
    "Missing Daily Work Log", `Hi Devansh, your Daily Work Log for ${yesterday} is still pending. Please submit it when you can.`,
    "sent", null, "flg_1", `missing_report:emp_cs_2:${yesterday}:teams_dm`);
  insertNotif.run("notif_2", "emp_cs_2", "Devansh Patel", "devansh.p@workpulse.io", "missing_report", "outlook_email",
    "WorkPulse Reminder: Missing Daily Work Log", `Your Daily Work Log for ${yesterday} has not been submitted.`,
    "sent", null, "flg_1", `missing_report:emp_cs_2:${yesterday}:outlook_email`);
  insertNotif.run("notif_3", "emp_mgr_cs", "Priya Nair", "priya.nair@workpulse.io", "manager_escalation", "teams_dm",
    "Escalation: Repeated Missing Report", `Devansh Patel has repeated missing Daily Work Logs (${twoDaysAgo}, ${yesterday}).`,
    "sent", null, "flg_2", `escalation:emp_cs_2:${twoDaysAgo}:teams_dm`);
  insertNotif.run("notif_4", "emp_dev_1", "Ananya Deshmukh", "ananya.d@workpulse.io", "daily_reminder", "teams_dm",
    "Daily Work Log Reminder", `Friendly reminder to submit your Daily Work Log for ${today} before 20:00 IST.`,
    "sent", null, null, `daily_reminder:emp_dev_1:${today}:teams_dm`);

  // Audit logs
  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (id, entity_type, entity_id, actor_id, actor_name, action, changes_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run("aud_1", "daily_log", "log_ananya_1", "emp_dev_1", "Ananya Deshmukh", "submitted",
    JSON.stringify({ from: "draft", to: "submitted", log_date: yesterday }));
  insertAudit.run("aud_2", "daily_log", "log_meera_1", "emp_cs_1", "Meera Krishnan", "submitted",
    JSON.stringify({ from: "draft", to: "submitted", log_date: yesterday, workday_status: "deployment_support" }));
  insertAudit.run("aud_3", "leave_request", "lv_2", "emp_mgr_eng", "Aarav Mehta", "approved",
    JSON.stringify({ employee_id: "emp_dev_2", date: twoDaysAgo, status: "approved" }));
}
