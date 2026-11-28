import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { hashPassword } from "@/lib/security/password";

export async function GET() {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const departments = db.prepare("SELECT * FROM departments ORDER BY name ASC").all();
  const shifts = db.prepare("SELECT * FROM shifts ORDER BY name ASC").all();
  const employees = db
    .prepare(
      `SELECT e.*, d.name as department_name, m.name as manager_name, s.name as shift_name
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN employees m ON m.id = e.manager_id
       LEFT JOIN shifts s ON s.id = e.shift_id
       ORDER BY e.name ASC`
    )
    .all();
  const categories = db.prepare("SELECT * FROM activity_categories ORDER BY sort_order ASC").all();
  const workdayStatuses = db.prepare("SELECT * FROM workday_statuses ORDER BY id ASC").all();
  const holidays = db.prepare("SELECT * FROM holidays ORDER BY date ASC").all();
  const leaveRequests = db
    .prepare(
      `SELECT lr.*, e.name as employee_name, e.employee_code
       FROM leave_requests lr
       JOIN employees e ON e.id = lr.employee_id
       ORDER BY lr.start_date DESC`
    )
    .all();
  const notificationRules = db.prepare("SELECT * FROM notification_rules ORDER BY id ASC").all();

  return NextResponse.json({
    departments,
    shifts,
    employees,
    categories,
    workdayStatuses,
    holidays,
    leaveRequests,
    notificationRules,
  });
}

export async function POST(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const entity = String(body.entity || "");
  const db = getDb();

  // Employees can submit leave requests for themselves; all other config requires hr_admin or sys_admin (or manager for leave approval)
  if (entity === "leave_request") {
    const id = `lv_${crypto.randomUUID().slice(0, 8)}`;
    const empId = String(body.employee_id || actor.id);
    db.prepare(
      `INSERT INTO leave_requests (id, employee_id, start_date, end_date, leave_type, approval_status, source, reason)
       VALUES (?, ?, ?, ?, ?, 'pending', 'manual', ?)`
    ).run(id, empId, String(body.start_date), String(body.end_date), String(body.leave_type || "Casual Leave"), String(body.reason || ""));

    recordAudit({
      entityType: "leave_request",
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      action: "created_pending",
      changes: body,
    });
    return NextResponse.json({ ok: true, id });
  }

  if (entity === "employee") {
    if (!requireRole(actor, ["hr_admin", "ceo", "sys_admin"])) {
      return NextResponse.json({ error: "Only HR/Admin, CEO, or System Admin can add employees" }, { status: 403 });
    }
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const employeeCode = String(body.employee_code || "").trim();
    const password = String(body.password || "WorkPulse@2026");

    if (!name || !email || !email.includes("@") || !employeeCode) {
      return NextResponse.json({ error: "Employee code, name, and valid email are required" }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Initial password must be at least 6 characters" }, { status: 400 });
    }

    const existing = db
      .prepare("SELECT id FROM employees WHERE lower(email) = lower(?) OR employee_code = ?")
      .get(email, employeeCode) as { id: string } | undefined;
    if (existing) {
      return NextResponse.json({ error: "An employee with this email or code already exists" }, { status: 409 });
    }

    const allowedRoles = ["employee", "manager", "hr_admin", "ceo", "sys_admin"];
    const role = allowedRoles.includes(String(body.role)) ? String(body.role) : "employee";
    const id = `emp_${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(
      `INSERT INTO employees (
        id, employee_code, name, email, password_hash, role,
        department_id, manager_id, shift_id, timezone, flexible_schedule, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    ).run(
      id,
      employeeCode,
      name,
      email,
      hashPassword(password),
      role,
      String(body.department_id || "dept_eng"),
      body.manager_id ? String(body.manager_id) : null,
      String(body.shift_id || "shift_ist_day"),
      String(body.timezone || "Asia/Kolkata"),
      body.flexible_schedule ? 1 : 0
    );

    recordAudit({
      entityType: "employee",
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      action: "employee_created",
      changes: { employee_code: employeeCode, name, email, role, department_id: body.department_id },
    });
    return NextResponse.json({ ok: true, id });
  }

  if (entity === "department") {
    if (!requireRole(actor, ["hr_admin", "ceo", "sys_admin"])) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const id = `dept_${crypto.randomUUID().slice(0, 6)}`;
    db.prepare("INSERT INTO departments (id, name, head_name) VALUES (?, ?, ?)").run(
      id,
      String(body.name || "").trim(),
      String(body.head_name || "TBD").trim()
    );
    recordAudit({ entityType: "config", entityId: id, actorId: actor.id, actorName: actor.name, action: "department_created", changes: body });
    return NextResponse.json({ ok: true, id });
  }

  if (!requireRole(actor, ["hr_admin", "sys_admin"])) {
    return NextResponse.json({ error: "Only HR/Admin or System Admin can modify configuration" }, { status: 403 });
  }

  if (entity === "shift") {
    const id = `shift_${crypto.randomUUID().slice(0, 6)}`;
    db.prepare(
      `INSERT INTO shifts (id, name, start_time, end_time, timezone, working_days, reporting_window_minutes, grace_period_minutes, reminder_offset_minutes, escalation_offset_minutes, external_submission_window_hours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(body.name),
      String(body.start_time || "09:30"),
      String(body.end_time || "18:30"),
      String(body.timezone || "Asia/Kolkata"),
      JSON.stringify(body.working_days || [1, 2, 3, 4, 5]),
      Number(body.reporting_window_minutes ?? 90),
      Number(body.grace_period_minutes ?? 30),
      Number(body.reminder_offset_minutes ?? 0),
      Number(body.escalation_offset_minutes ?? 180),
      Number(body.external_submission_window_hours ?? 48)
    );
    recordAudit({ entityType: "config", entityId: id, actorId: actor.id, actorName: actor.name, action: "shift_created", changes: body });
    return NextResponse.json({ ok: true, id });
  }

  if (entity === "holiday") {
    const id = `hol_${crypto.randomUUID().slice(0, 6)}`;
    db.prepare("INSERT INTO holidays (id, date, name, department_id, is_active) VALUES (?, ?, ?, ?, 1)").run(
      id,
      String(body.date),
      String(body.name),
      body.department_id ? String(body.department_id) : null
    );
    recordAudit({ entityType: "config", entityId: id, actorId: actor.id, actorName: actor.name, action: "holiday_created", changes: body });
    return NextResponse.json({ ok: true, id });
  }

  if (entity === "category") {
    const id = `cat_${crypto.randomUUID().slice(0, 6)}`;
    db.prepare("INSERT INTO activity_categories (id, name, group_type, is_active, sort_order) VALUES (?, ?, ?, 1, 99)").run(
      id,
      String(body.name),
      String(body.group_type || "work")
    );
    recordAudit({ entityType: "config", entityId: id, actorId: actor.id, actorName: actor.name, action: "category_created", changes: body });
    return NextResponse.json({ ok: true, id });
  }

  return NextResponse.json({ error: "Unsupported entity type" }, { status: 400 });
}

export async function PATCH(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const entity = String(body.entity || "");
  const db = getDb();

  if (entity === "leave_approval") {
    if (!requireRole(actor, ["hr_admin", "manager", "sys_admin"])) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const status = body.approval_status === "approved" ? "approved" : "rejected";
    db.prepare("UPDATE leave_requests SET approval_status = ?, approved_by = ? WHERE id = ?").run(
      status,
      actor.id,
      String(body.id)
    );
    recordAudit({ entityType: "leave_request", entityId: String(body.id), actorId: actor.id, actorName: actor.name, action: status, changes: body });
    return NextResponse.json({ ok: true });
  }

  if (!requireRole(actor, ["hr_admin", "sys_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (entity === "notification_rule") {
    db.prepare(
      `UPDATE notification_rules SET is_enabled = ?, channel_primary = ?, channel_backup = ?, repeated_threshold_days = ? WHERE id = ?`
    ).run(
      body.is_enabled ? 1 : 0,
      String(body.channel_primary || "teams_dm"),
      String(body.channel_backup || "outlook_email"),
      Number(body.repeated_threshold_days ?? 3),
      String(body.id)
    );
    recordAudit({ entityType: "config", entityId: String(body.id), actorId: actor.id, actorName: actor.name, action: "notification_rule_updated", changes: body });
    return NextResponse.json({ ok: true });
  }

  if (entity === "employee_schedule") {
    db.prepare(
      `UPDATE employees SET shift_id = ?, timezone = ?, flexible_schedule = ? WHERE id = ?`
    ).run(
      String(body.shift_id),
      String(body.timezone || "Asia/Kolkata"),
      body.flexible_schedule ? 1 : 0,
      String(body.id)
    );
    recordAudit({ entityType: "config", entityId: String(body.id), actorId: actor.id, actorName: actor.name, action: "employee_schedule_updated", changes: body });
    return NextResponse.json({ ok: true });
  }

  if (entity === "category") {
    db.prepare(
      `UPDATE activity_categories SET is_active = ?, name = COALESCE(?, name) WHERE id = ?`
    ).run(body.is_active ? 1 : 0, body.name ? String(body.name) : null, String(body.id));
    recordAudit({ entityType: "config", entityId: String(body.id), actorId: actor.id, actorName: actor.name, action: "category_updated", changes: body });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported patch entity" }, { status: 400 });
}
