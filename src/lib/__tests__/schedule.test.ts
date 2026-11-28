import test from "node:test";
import assert from "node:assert/strict";
import { evaluateEmployeeSchedule } from "../schedule.ts";
import type { Employee, Shift } from "../types.ts";

const baseShift: Shift = {
  id: "shift_ist_day",
  name: "IST Day Shift",
  start_time: "09:30",
  end_time: "18:30",
  timezone: "Asia/Kolkata",
  working_days: "[1,2,3,4,5]",
  reporting_window_minutes: 90,
  grace_period_minutes: 30,
  reminder_offset_minutes: 0,
  escalation_offset_minutes: 180,
  external_submission_window_hours: 48,
};

const baseEmployee: Employee = {
  id: "emp_1",
  employee_code: "WP-101",
  name: "Ananya",
  email: "ananya@workpulse.io",
  entra_oid: null,
  role: "employee",
  department_id: "dept_eng",
  manager_id: "emp_mgr",
  shift_id: "shift_ist_day",
  timezone: "Asia/Kolkata",
  flexible_schedule: 0,
  custom_start_time: null,
  custom_end_time: null,
  custom_working_days: null,
  status: "active",
};

test("calculates schedule-aware deadline and grace period on a working day", () => {
  // 2026-11-26 is Thursday
  const res = evaluateEmployeeSchedule({
    employee: baseEmployee,
    shift: baseShift,
    dateStr: "2026-11-26",
    holidays: [],
    leaves: [],
  });
  assert.equal(res.isWorkingDay, true);
  assert.equal(res.reportingRequired, true);
  assert.equal(res.deadlineTime, "20:00");
  assert.equal(res.graceEndTime, "20:30");
  assert.equal(res.timezone, "Asia/Kolkata");
});

test("suppresses daily reporting on approved leave and holidays", () => {
  const holidayRes = evaluateEmployeeSchedule({
    employee: baseEmployee,
    shift: baseShift,
    dateStr: "2026-11-26",
    holidays: [{ date: "2026-11-26", name: "Foundation Day", department_id: null }],
    leaves: [],
  });
  assert.equal(holidayRes.reportingRequired, false);
  assert.equal(holidayRes.isHoliday, true);

  const approvedLeaveRes = evaluateEmployeeSchedule({
    employee: baseEmployee,
    shift: baseShift,
    dateStr: "2026-11-26",
    holidays: [],
    leaves: [{ start_date: "2026-11-26", end_date: "2026-11-26", approval_status: "approved", leave_type: "Sick Leave" }],
  });
  assert.equal(approvedLeaveRes.reportingRequired, false);
  assert.equal(approvedLeaveRes.hasApprovedLeave, true);
});

test("does NOT suppress daily reporting on pending leave", () => {
  const res = evaluateEmployeeSchedule({
    employee: baseEmployee,
    shift: baseShift,
    dateStr: "2026-11-26",
    holidays: [],
    leaves: [{ start_date: "2026-11-26", end_date: "2026-11-26", approval_status: "pending", leave_type: "Casual Leave" }],
  });
  assert.equal(res.hasPendingLeave, true);
  assert.equal(res.hasApprovedLeave, false);
  assert.equal(res.reportingRequired, true);
});

test("supports flexible schedules and non-working weekend days", () => {
  const flexEmp: Employee = {
    ...baseEmployee,
    flexible_schedule: 1,
    custom_start_time: "10:30",
    custom_end_time: "19:30",
  };
  const flexRes = evaluateEmployeeSchedule({
    employee: flexEmp,
    shift: baseShift,
    dateStr: "2026-11-26",
    holidays: [],
    leaves: [],
  });
  assert.equal(flexRes.deadlineTime, "21:00");
  assert.equal(flexRes.graceEndTime, "21:30");

  // 2026-11-28 is Saturday
  const satRes = evaluateEmployeeSchedule({
    employee: baseEmployee,
    shift: baseShift,
    dateStr: "2026-11-28",
    holidays: [],
    leaves: [],
  });
  assert.equal(satRes.isWorkingDay, false);
  assert.equal(satRes.reportingRequired, false);
});
