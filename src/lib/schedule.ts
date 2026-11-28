import type { Employee, Shift } from "./types";

export interface ScheduleEvaluation {
  date: string;
  timezone: string;
  isWorkingDay: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  hasApprovedLeave: boolean;
  hasPendingLeave: boolean;
  reportingRequired: boolean;
  suppressionReason: string | null;
  shiftStart: string;
  shiftEnd: string;
  deadlineTime: string;
  graceEndTime: string;
  reminderTime: string;
  escalationTime: string;
  externalSummaryDeadlineHours: number;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function formatMinutes(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  const dayOverflow = totalMinutes >= 1440 ? " (+1d)" : "";
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}${dayOverflow}`;
}

export function getDayOfWeekInTimezone(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dt.getUTCDay();
}

export function evaluateEmployeeSchedule(params: {
  employee: Employee;
  shift: Shift;
  dateStr: string;
  holidays: Array<{ date: string; name: string; department_id: string | null }>;
  leaves: Array<{ start_date: string; end_date: string; approval_status: string; leave_type: string }>;
}): ScheduleEvaluation {
  const { employee, shift, dateStr, holidays, leaves } = params;
  const timezone = employee.timezone || shift.timezone || "Asia/Kolkata";

  const workingDaysRaw =
    employee.flexible_schedule && employee.custom_working_days
      ? employee.custom_working_days
      : shift.working_days;
  let workingDays: number[] = [1, 2, 3, 4, 5];
  try {
    workingDays = JSON.parse(workingDaysRaw);
  } catch {
    workingDays = [1, 2, 3, 4, 5];
  }

  const dow = getDayOfWeekInTimezone(dateStr);
  const isWorkingDay = workingDays.includes(dow);

  const matchingHoliday = holidays.find(
    (h) => h.date === dateStr && (!h.department_id || h.department_id === employee.department_id)
  );
  const isHoliday = Boolean(matchingHoliday);

  const approvedLeave = leaves.find(
    (l) => l.approval_status === "approved" && dateStr >= l.start_date && dateStr <= l.end_date
  );
  const pendingLeave = leaves.find(
    (l) => l.approval_status === "pending" && dateStr >= l.start_date && dateStr <= l.end_date
  );

  const shiftStart =
    employee.flexible_schedule && employee.custom_start_time
      ? employee.custom_start_time
      : shift.start_time;
  const shiftEnd =
    employee.flexible_schedule && employee.custom_end_time
      ? employee.custom_end_time
      : shift.end_time;

  const endMin = parseMinutes(shiftEnd);
  const startMin = parseMinutes(shiftStart);
  const effectiveEndMin = endMin <= startMin ? endMin + 1440 : endMin;

  const deadlineMin = effectiveEndMin + shift.reporting_window_minutes;
  const graceEndMin = deadlineMin + shift.grace_period_minutes;
  const reminderMin = effectiveEndMin + shift.reminder_offset_minutes;
  const escalationMin = effectiveEndMin + shift.escalation_offset_minutes;

  // Approved leave and configured non-working days/holidays suppress daily reporting.
  // Pending leave MUST NOT suppress daily reporting.
  let reportingRequired = true;
  let suppressionReason: string | null = null;

  if (isHoliday) {
    reportingRequired = false;
    suppressionReason = `Holiday: ${matchingHoliday?.name}`;
  } else if (!isWorkingDay) {
    reportingRequired = false;
    suppressionReason = "Configured Non-working Day";
  } else if (approvedLeave) {
    reportingRequired = false;
    suppressionReason = `Approved ${approvedLeave.leave_type}`;
  }

  return {
    date: dateStr,
    timezone,
    isWorkingDay,
    isHoliday,
    holidayName: matchingHoliday?.name ?? null,
    hasApprovedLeave: Boolean(approvedLeave),
    hasPendingLeave: Boolean(pendingLeave),
    reportingRequired,
    suppressionReason,
    shiftStart,
    shiftEnd,
    deadlineTime: formatMinutes(deadlineMin),
    graceEndTime: formatMinutes(graceEndMin),
    reminderTime: formatMinutes(reminderMin),
    escalationTime: formatMinutes(escalationMin),
    externalSummaryDeadlineHours: shift.external_submission_window_hours,
  };
}

export function getTodayInTimezone(timezone = "Asia/Kolkata"): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}
