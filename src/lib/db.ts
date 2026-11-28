import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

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

function seedHolidays2026(db: DatabaseSync): void {
  const holCount = db.prepare("SELECT COUNT(*) as cnt FROM holidays").get() as { cnt: number };
  if (holCount.cnt > 0) return;

  const holidays2026: Array<[string, string, string]> = [
    ["hol_2026_01", "2026-01-01", "New Year's Day (General)"],
    ["hol_2026_02", "2026-01-14", "Makar Sankranti (General)"],
    ["hol_2026_03", "2026-01-26", "Republic Day (General)"],
    ["hol_2026_04", "2026-03-03", "Holika Dahana (General)"],
    ["hol_2026_05", "2026-03-04", "Holi (General)"],
    ["hol_2026_06", "2026-05-01", "Maharashtra Day / Labour Day (General)"],
    ["hol_2026_07", "2026-08-15", "Independence Day (General)"],
    ["hol_2026_08", "2026-08-28", "Raksha Bandhan (General)"],
    ["hol_2026_09", "2026-10-02", "Gandhi Jayanti (General)"],
    ["hol_2026_10", "2026-10-19", "Navratri (General)"],
    ["hol_2026_11", "2026-10-20", "Dussehra (General)"],
    ["hol_2026_12", "2026-11-06", "Diwali (General)"],
    ["hol_2026_13", "2026-11-07", "Diwali (General)"],
    ["hol_2026_14", "2026-12-25", "Christmas (General)"],
  ];

  const insertHol = db.prepare(
    "INSERT OR IGNORE INTO holidays (id, date, name, department_id, is_active) VALUES (?, ?, ?, NULL, 1)"
  );
  for (const [id, date, name] of holidays2026) {
    insertHol.run(id, date, name);
  }
}

function seedDatabase(db: DatabaseSync): void {
  seedHolidays2026(db);

  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM departments").get() as { cnt: number };
  if (countRow.cnt > 0) return;

  // Reference Departments (no pre-populated employees or activity data)
  const insertDept = db.prepare("INSERT INTO departments (id, name, head_name) VALUES (?, ?, ?)");
  insertDept.run("dept_eng", "Engineering", "TBD");
  insertDept.run("dept_cs", "Customer Success & Deployments", "TBD");
  insertDept.run("dept_sales", "Enterprise Sales", "TBD");
  insertDept.run("dept_hr", "People Operations & HR", "TBD");
  insertDept.run("dept_exec", "Executive Leadership", "TBD");

  // Default Shift Templates
  const insertShift = db.prepare(`
    INSERT INTO shifts (
      id, name, start_time, end_time, timezone, working_days,
      reporting_window_minutes, grace_period_minutes, reminder_offset_minutes,
      escalation_offset_minutes, external_submission_window_hours
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertShift.run("shift_ist_day", "IST Day Shift (09:30 - 18:30)", "09:30", "18:30", "Asia/Kolkata", "[1,2,3,4,5]", 90, 30, 0, 180, 48);
  insertShift.run("shift_ist_late", "IST UK/EU Overlap (13:00 - 22:00)", "13:00", "22:00", "Asia/Kolkata", "[1,2,3,4,5]", 90, 30, 0, 180, 48);
  insertShift.run("shift_us_est", "US East Support (09:00 - 18:00 EST)", "09:00", "18:00", "America/New_York", "[1,2,3,4,5]", 90, 45, 15, 240, 72);
  insertShift.run("shift_weekend", "Weekend Support (Wed-Sun)", "10:00", "19:00", "Asia/Kolkata", "[0,3,4,5,6]", 120, 30, 0, 180, 48);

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

  // Default Notification Rules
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
}
