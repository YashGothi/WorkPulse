import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canAccessEmployeeData, getCurrentUser } from "@/lib/auth";
import { evaluateEmployeeSchedule, getTodayInTimezone } from "@/lib/schedule";
import type { Shift } from "@/lib/types";

export async function GET(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const targetId = searchParams.get("employeeId") || actor.id;
  if (!canAccessEmployeeData(actor, targetId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const employee = db
    .prepare(
      `SELECT e.*, d.name as department_name, m.name as manager_name, s.name as shift_name
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN employees m ON m.id = e.manager_id
       LEFT JOIN shifts s ON s.id = e.shift_id
       WHERE e.id = ?`
    )
    .get(targetId) as (typeof actor & { shift_name: string }) | undefined;

  if (!employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const shift = db.prepare("SELECT * FROM shifts WHERE id = ?").get(employee.shift_id) as unknown as Shift;
  const dateStr = searchParams.get("date") || getTodayInTimezone(employee.timezone || "Asia/Kolkata");

  const holidays = db
    .prepare("SELECT date, name, department_id FROM holidays WHERE is_active = 1")
    .all() as Array<{ date: string; name: string; department_id: string | null }>;

  const leaves = db
    .prepare("SELECT * FROM leave_requests WHERE employee_id = ? ORDER BY start_date DESC")
    .all(employee.id) as Array<{
      id: string;
      start_date: string;
      end_date: string;
      leave_type: string;
      approval_status: string;
      reason: string;
    }>;

  const scheduleEval = evaluateEmployeeSchedule({
    employee,
    shift,
    dateStr,
    holidays,
    leaves,
  });

  const currentLog = db
    .prepare("SELECT * FROM daily_logs WHERE employee_id = ? AND log_date = ?")
    .get(employee.id, dateStr) as Record<string, unknown> | undefined;

  const entries = currentLog
    ? db
        .prepare("SELECT * FROM activity_entries WHERE daily_log_id = ? ORDER BY start_time ASC, created_at ASC")
        .all(String(currentLog.id))
    : [];

  const history = db
    .prepare(
      `SELECT dl.*,
        (SELECT COUNT(*) FROM activity_entries ae WHERE ae.daily_log_id = dl.id) as entry_count
       FROM daily_logs dl
       WHERE dl.employee_id = ?
       ORDER BY dl.log_date DESC
       LIMIT 14`
    )
    .all(employee.id);

  const flags = db
    .prepare("SELECT * FROM flags WHERE employee_id = ? ORDER BY flag_date DESC, created_at DESC LIMIT 20")
    .all(employee.id);

  const notifications = db
    .prepare("SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC LIMIT 20")
    .all(employee.id);

  const categories = db
    .prepare("SELECT * FROM activity_categories WHERE is_active = 1 ORDER BY sort_order ASC")
    .all();

  const workdayStatuses = db
    .prepare("SELECT * FROM workday_statuses WHERE is_active = 1")
    .all();

  const pendingFollowUps = db
    .prepare(
      `SELECT id, log_date, title, category_name, customer_project_event, follow_up_details, follow_up_status
       FROM activity_entries
       WHERE employee_id = ? AND follow_up_required = 1 AND follow_up_status = 'open'
       ORDER BY log_date DESC`
    )
    .all(employee.id);

  return NextResponse.json({
    employee,
    shift,
    schedule: scheduleEval,
    currentLog: currentLog ?? null,
    entries,
    history,
    flags,
    notifications,
    leaves,
    categories,
    workdayStatuses,
    pendingFollowUps,
  });
}
