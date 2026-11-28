import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canAccessEmployeeData, getCurrentUser } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");
  const employeeId = searchParams.get("employeeId");
  const departmentId = searchParams.get("departmentId");
  const managerId = searchParams.get("managerId");
  const shiftId = searchParams.get("shiftId");
  const workdayStatus = searchParams.get("workdayStatus");
  const reportingStatus = searchParams.get("reportingStatus");
  const categoryId = searchParams.get("categoryId");

  const db = getDb();
  const where: string[] = ["1=1"];
  const params: (string | number)[] = [];

  // RBAC scoping
  if (actor.role === "employee") {
    where.push("dl.employee_id = ?");
    params.push(actor.id);
  } else if (actor.role === "manager") {
    where.push("(e.manager_id = ? OR dl.employee_id = ?)");
    params.push(actor.id, actor.id);
  }

  if (date) {
    where.push("dl.log_date = ?");
    params.push(date);
  }
  if (employeeId) {
    where.push("dl.employee_id = ?");
    params.push(employeeId);
  }
  if (departmentId) {
    where.push("e.department_id = ?");
    params.push(departmentId);
  }
  if (managerId) {
    where.push("e.manager_id = ?");
    params.push(managerId);
  }
  if (shiftId) {
    where.push("e.shift_id = ?");
    params.push(shiftId);
  }
  if (workdayStatus) {
    where.push("dl.workday_status_code = ?");
    params.push(workdayStatus);
  }
  if (reportingStatus) {
    where.push("dl.submission_status = ?");
    params.push(reportingStatus);
  }
  if (categoryId) {
    where.push("EXISTS (SELECT 1 FROM activity_entries ae WHERE ae.daily_log_id = dl.id AND ae.category_id = ?)");
    params.push(categoryId);
  }

  const logs = db
    .prepare(
      `SELECT dl.*, e.name as employee_name, e.employee_code, e.department_id,
              d.name as department_name, m.name as manager_name, s.name as shift_name,
              (SELECT COUNT(*) FROM activity_entries ae WHERE ae.daily_log_id = dl.id) as entry_count
       FROM daily_logs dl
       JOIN employees e ON e.id = dl.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN employees m ON m.id = e.manager_id
       LEFT JOIN shifts s ON s.id = e.shift_id
       WHERE ${where.join(" AND ")}
       ORDER BY dl.log_date DESC, e.name ASC
       LIMIT 100`
    )
    .all(...params);

  // Attach entries for each log
  const entryStmt = db.prepare("SELECT * FROM activity_entries WHERE daily_log_id = ? ORDER BY start_time ASC, created_at ASC");
  const enriched = (logs as Array<Record<string, unknown>>).map((log) => ({
    ...log,
    entries: entryStmt.all(String(log.id)),
  }));

  return NextResponse.json({ logs: enriched });
}

export async function POST(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const employeeId = String(body.employee_id || actor.id);

  if (!canAccessEmployeeData(actor, employeeId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const logDate = String(body.log_date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
    return NextResponse.json({ error: "Valid log_date (YYYY-MM-DD) is required" }, { status: 400 });
  }

  const submissionStatus = body.submission_status === "submitted" ? "submitted" : "draft";
  const workdayStatusCode = String(body.workday_status_code || "regular");
  const workdayStatusState = ["declared", "approved", "verified"].includes(body.workday_status_state)
    ? String(body.workday_status_state)
    : "declared";

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM daily_logs WHERE employee_id = ? AND log_date = ?")
    .get(employeeId, logDate) as Record<string, unknown> | undefined;

  const nowIso = new Date().toISOString();
  const logId = existing ? String(existing.id) : `log_${crypto.randomUUID().slice(0, 8)}`;

  if (existing) {
    db.prepare(
      `UPDATE daily_logs SET
         workday_status_code = ?,
         workday_status_state = ?,
         submission_status = ?,
         work_completed = ?,
         work_in_progress = ?,
         pending_work = ?,
         blockers = ?,
         dependencies = ?,
         follow_ups_summary = ?,
         tomorrows_priorities = ?,
         submitted_at = CASE WHEN ? = 'submitted' THEN COALESCE(submitted_at, ?) ELSE submitted_at END,
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      workdayStatusCode,
      workdayStatusState,
      submissionStatus,
      String(body.work_completed || ""),
      String(body.work_in_progress || ""),
      String(body.pending_work || ""),
      String(body.blockers || ""),
      String(body.dependencies || ""),
      String(body.follow_ups_summary || ""),
      String(body.tomorrows_priorities || ""),
      submissionStatus,
      nowIso,
      logId
    );
  } else {
    db.prepare(
      `INSERT INTO daily_logs (
         id, employee_id, log_date, workday_status_code, workday_status_state, submission_status,
         work_completed, work_in_progress, pending_work, blockers, dependencies, follow_ups_summary,
         tomorrows_priorities, submitted_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      logId,
      employeeId,
      logDate,
      workdayStatusCode,
      workdayStatusState,
      submissionStatus,
      String(body.work_completed || ""),
      String(body.work_in_progress || ""),
      String(body.pending_work || ""),
      String(body.blockers || ""),
      String(body.dependencies || ""),
      String(body.follow_ups_summary || ""),
      String(body.tomorrows_priorities || ""),
      submissionStatus === "submitted" ? nowIso : null
    );
  }

  // Replace activity entries if provided
  if (Array.isArray(body.entries)) {
    db.prepare("DELETE FROM activity_entries WHERE daily_log_id = ?").run(logId);
    const catStmt = db.prepare("SELECT id, name FROM activity_categories WHERE id = ?");
    const insertEntry = db.prepare(`
      INSERT INTO activity_entries (
        id, daily_log_id, employee_id, log_date, category_id, category_name, title, description,
        customer_project_event, start_time, end_time, duration_minutes, status, deliverable_outcome,
        follow_up_required, follow_up_details, follow_up_status, attachment_link, meeting_type,
        participants_team, external_type, external_metadata, external_declared_in_advance, external_summary_completed
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const raw of body.entries) {
      if (!raw || !String(raw.title || "").trim()) continue;
      const cat = catStmt.get(String(raw.category_id || "cat_proj")) as { id: string; name: string } | undefined;
      const entryId = raw.id && String(raw.id).startsWith("act_") ? String(raw.id) : `act_${crypto.randomUUID().slice(0, 8)}`;
      insertEntry.run(
        entryId,
        logId,
        employeeId,
        logDate,
        cat?.id ?? "cat_proj",
        cat?.name ?? String(raw.category_name || "Project / Technical Work"),
        String(raw.title).trim(),
        String(raw.description || ""),
        String(raw.customer_project_event || ""),
        String(raw.start_time || ""),
        String(raw.end_time || ""),
        raw.duration_minutes ? Number(raw.duration_minutes) : null,
        String(raw.status || "Completed"),
        String(raw.deliverable_outcome || ""),
        raw.follow_up_required ? 1 : 0,
        String(raw.follow_up_details || ""),
        raw.follow_up_status === "completed" ? "completed" : "open",
        String(raw.attachment_link || ""),
        String(raw.meeting_type || ""),
        String(raw.participants_team || ""),
        raw.external_type ? String(raw.external_type) : null,
        raw.external_metadata ? (typeof raw.external_metadata === "string" ? raw.external_metadata : JSON.stringify(raw.external_metadata)) : null,
        raw.external_declared_in_advance ? 1 : 0,
        raw.external_summary_completed === false || raw.external_summary_completed === 0 ? 0 : 1
      );
    }
  }

  // Auto-resolve missing/incomplete flags when submitted
  if (submissionStatus === "submitted") {
    const openFlags = db
      .prepare(
        `SELECT id, status FROM flags
         WHERE employee_id = ? AND flag_date = ?
           AND flag_type IN ('daily_log_missing', 'incomplete_daily_log')
           AND status != 'resolved'`
      )
      .all(employeeId, logDate) as Array<{ id: string; status: string }>;

    for (const f of openFlags) {
      db.prepare(
        `UPDATE flags SET status = 'resolved', resolution_note = 'Auto-resolved upon Daily Work Log submission.',
         resolved_by = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(actor.id, f.id);
      db.prepare(
        `INSERT INTO flag_history (id, flag_id, actor_id, actor_name, action, from_status, to_status, note)
         VALUES (?, ?, ?, ?, 'auto_resolved', ?, 'resolved', 'Daily Work Log submitted')`
      ).run(`fh_${crypto.randomUUID().slice(0, 8)}`, f.id, actor.id, actor.name, f.status);
    }
  }

  recordAudit({
    entityType: "daily_log",
    entityId: logId,
    actorId: actor.id,
    actorName: actor.name,
    action: existing ? (submissionStatus === "submitted" ? "submitted_or_updated" : "updated_draft") : submissionStatus === "submitted" ? "created_and_submitted" : "created_draft",
    changes: {
      log_date: logDate,
      workday_status_code: workdayStatusCode,
      submission_status: submissionStatus,
      entry_count: Array.isArray(body.entries) ? body.entries.length : undefined,
    },
  });

  const savedLog = db.prepare("SELECT * FROM daily_logs WHERE id = ?").get(logId);
  const savedEntries = db.prepare("SELECT * FROM activity_entries WHERE daily_log_id = ?").all(logId);
  return NextResponse.json({ log: savedLog, entries: savedEntries });
}
