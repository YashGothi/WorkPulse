import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { evaluateEmployeeSchedule, getTodayInTimezone } from "@/lib/schedule";
import type { Employee, Shift } from "@/lib/types";

export async function GET(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireRole(actor, ["manager", "hr_admin", "ceo", "sys_admin"])) {
    return NextResponse.json({ error: "Forbidden: Dashboard access restricted by role" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || getTodayInTimezone("Asia/Kolkata");
  const departmentId = searchParams.get("departmentId") || "";
  const managerId = searchParams.get("managerId") || "";
  const shiftId = searchParams.get("shiftId") || "";
  const workdayStatus = searchParams.get("workdayStatus") || "";
  const period = searchParams.get("period") || "weekly"; // weekly | monthly
  const format = searchParams.get("format") || "json"; // json | csv

  const db = getDb();

  // Determine visible employees based on RBAC
  let empQuery = `
    SELECT e.*, d.name as department_name, m.name as manager_name, s.name as shift_name
    FROM employees e
    LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN employees m ON m.id = e.manager_id
    LEFT JOIN shifts s ON s.id = e.shift_id
    WHERE e.status = 'active' AND e.role != 'ceo'
  `;
  const empParams: string[] = [];

  if (actor.role === "employee") {
    empQuery += " AND e.id = ?";
    empParams.push(actor.id);
  } else if (actor.role === "manager") {
    empQuery += " AND (e.manager_id = ? OR e.id = ?)";
    empParams.push(actor.id, actor.id);
  }

  if (departmentId) {
    empQuery += " AND e.department_id = ?";
    empParams.push(departmentId);
  }
  if (managerId) {
    empQuery += " AND e.manager_id = ?";
    empParams.push(managerId);
  }
  if (shiftId) {
    empQuery += " AND e.shift_id = ?";
    empParams.push(shiftId);
  }

  const employees = db.prepare(empQuery).all(...empParams) as unknown as Array<
    Employee & { department_name: string; manager_name: string | null; shift_name: string }
  >;
  const shifts = db.prepare("SELECT * FROM shifts").all() as unknown as Shift[];
  const holidays = db
    .prepare("SELECT date, name, department_id FROM holidays WHERE is_active = 1")
    .all() as unknown as Array<{ date: string; name: string; department_id: string | null }>;

  let scheduledCount = 0;
  let submittedCount = 0;
  let pendingCount = 0;
  let suppressedCount = 0;

  const employeeStatuses = employees.map((emp) => {
    const shift = shifts.find((s) => s.id === emp.shift_id) ?? shifts[0];
    const leaves = db
      .prepare("SELECT start_date, end_date, approval_status, leave_type FROM leave_requests WHERE employee_id = ?")
      .all(emp.id) as unknown as Array<{
        start_date: string;
        end_date: string;
        approval_status: string;
        leave_type: string;
      }>;

    const sched = evaluateEmployeeSchedule({
      employee: emp,
      shift,
      dateStr: date,
      holidays,
      leaves,
    });

    const log = db
      .prepare("SELECT * FROM daily_logs WHERE employee_id = ? AND log_date = ?")
      .get(emp.id, date) as Record<string, unknown> | undefined;

    if (sched.reportingRequired) {
      scheduledCount++;
      if (log?.submission_status === "submitted") {
        submittedCount++;
      } else {
        pendingCount++;
      }
    } else {
      suppressedCount++;
    }

    return {
      employee_id: emp.id,
      employee_code: emp.employee_code,
      name: emp.name,
      email: emp.email,
      role: emp.role,
      department_id: emp.department_id,
      department_name: emp.department_name,
      manager_name: emp.manager_name,
      shift_name: emp.shift_name,
      timezone: sched.timezone,
      reporting_required: sched.reportingRequired,
      suppression_reason: sched.suppressionReason,
      deadline_time: sched.deadlineTime,
      workday_status_code: log ? String(log.workday_status_code) : sched.hasApprovedLeave ? "leave" : "regular",
      submission_status: log ? String(log.submission_status) : sched.reportingRequired ? "missing" : "exempt",
      blockers: log ? String(log.blockers || "") : "",
      work_completed: log ? String(log.work_completed || "") : "",
    };
  }).filter((row) => !workdayStatus || row.workday_status_code === workdayStatus);

  const visibleIds = employees.map((e) => e.id);
  const placeholders = visibleIds.length > 0 ? visibleIds.map(() => "?").join(",") : "'none'";

  const daysBack = period === "monthly" ? 30 : 7;
  const startDateObj = new Date(date + "T12:00:00Z");
  startDateObj.setUTCDate(startDateObj.getUTCDate() - (daysBack - 1));
  const startDate = startDateObj.toISOString().slice(0, 10);

  const categoryBreakdown = db
    .prepare(
      `SELECT ae.category_name, COUNT(*) as count, COALESCE(SUM(ae.duration_minutes), 0) as total_minutes
       FROM activity_entries ae
       WHERE ae.employee_id IN (${placeholders}) AND ae.log_date BETWEEN ? AND ?
       GROUP BY ae.category_name
       ORDER BY count DESC`
    )
    .all(...visibleIds, startDate, date);

  const departmentSummary = db
    .prepare(
      `SELECT d.id, d.name,
         COUNT(DISTINCT e.id) as headcount,
         COUNT(DISTINCT CASE WHEN dl.submission_status = 'submitted' THEN dl.id END) as submitted_logs,
         COUNT(DISTINCT CASE WHEN f.status != 'resolved' THEN f.id END) as open_flags
       FROM departments d
       LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active' AND e.role != 'ceo'
       LEFT JOIN daily_logs dl ON dl.employee_id = e.id AND dl.log_date BETWEEN ? AND ?
       LEFT JOIN flags f ON f.employee_id = e.id
       WHERE d.id != 'dept_exec'
       GROUP BY d.id, d.name
       ORDER BY d.name ASC`
    )
    .all(startDate, date);

  const counts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM flags WHERE employee_id IN (${placeholders}) AND status != 'resolved') as open_flags,
         (SELECT COUNT(*) FROM flags WHERE employee_id IN (${placeholders}) AND flag_type = 'repeated_non_compliance' AND status != 'resolved') as repeated_exceptions,
         (SELECT COUNT(*) FROM activity_entries WHERE employee_id IN (${placeholders}) AND log_date BETWEEN ? AND ? AND category_name IN ('Customer Meetings','Customer Calls / Interactions','Customer Support','Customer Site Visit')) as customer_interactions,
         (SELECT COUNT(*) FROM activity_entries WHERE employee_id IN (${placeholders}) AND log_date BETWEEN ? AND ? AND external_type IS NOT NULL) as external_work,
         (SELECT COUNT(*) FROM activity_entries WHERE employee_id IN (${placeholders}) AND log_date BETWEEN ? AND ? AND category_name = 'Deployment') as deployments,
         (SELECT COUNT(*) FROM activity_entries WHERE employee_id IN (${placeholders}) AND log_date BETWEEN ? AND ? AND category_name IN ('Internal Meetings','Customer Meetings')) as meetings,
         (SELECT COUNT(*) FROM activity_entries WHERE employee_id IN (${placeholders}) AND follow_up_required = 1 AND follow_up_status = 'open') as pending_follow_ups,
         (SELECT COUNT(*) FROM daily_logs WHERE employee_id IN (${placeholders}) AND log_date BETWEEN ? AND ? AND TRIM(blockers) != '') as blockers_count`
    )
    .get(
      ...visibleIds,
      ...visibleIds,
      ...visibleIds, startDate, date,
      ...visibleIds, startDate, date,
      ...visibleIds, startDate, date,
      ...visibleIds, startDate, date,
      ...visibleIds,
      ...visibleIds, startDate, date
    ) as Record<string, number>;

  const openBlockers = db
    .prepare(
      `SELECT dl.log_date, dl.employee_id, e.name as employee_name, d.name as department_name, dl.blockers, dl.dependencies
       FROM daily_logs dl
       JOIN employees e ON e.id = dl.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE dl.employee_id IN (${placeholders}) AND dl.log_date BETWEEN ? AND ? AND TRIM(dl.blockers) != ''
       ORDER BY dl.log_date DESC
       LIMIT 25`
    )
    .all(...visibleIds, startDate, date);

  const openFollowUps = db
    .prepare(
      `SELECT ae.id, ae.log_date, ae.employee_id, e.name as employee_name, ae.title, ae.customer_project_event, ae.follow_up_details, ae.follow_up_status
       FROM activity_entries ae
       JOIN employees e ON e.id = ae.employee_id
       WHERE ae.employee_id IN (${placeholders}) AND ae.follow_up_required = 1 AND ae.follow_up_status = 'open'
       ORDER BY ae.log_date DESC
       LIMIT 25`
    )
    .all(...visibleIds);

  const complianceRate = scheduledCount > 0 ? Math.round((submittedCount / scheduledCount) * 100) : 100;

  if (format === "csv") {
    const header = "Employee Code,Name,Department,Manager,Shift,Date,Workday Status,Submission Status,Deadline,Blockers\n";
    const rows = employeeStatuses
      .map((r) =>
        [
          r.employee_code,
          `"${r.name}"`,
          `"${r.department_name || ""}"`,
          `"${r.manager_name || ""}"`,
          `"${r.shift_name || ""}"`,
          date,
          r.workday_status_code,
          r.submission_status,
          r.deadline_time,
          `"${(r.blockers || "").replace(/"/g, '""')}"`,
        ].join(",")
      )
      .join("\n");
    return new NextResponse(header + rows, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="workpulse-compliance-${date}.csv"`,
      },
    });
  }

  return NextResponse.json({
    date,
    period,
    startDate,
    overview: {
      scheduledCount,
      submittedCount,
      pendingCount,
      suppressedCount,
      complianceRate,
      ...counts,
    },
    employeeStatuses,
    categoryBreakdown,
    departmentSummary,
    openBlockers,
    openFollowUps,
  });
}
