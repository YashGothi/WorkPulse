"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  MapPin,
  Plus,
  Send,
  User,
} from "lucide-react";

interface PortalData {
  employee: {
    id: string;
    employee_code: string;
    name: string;
    email: string;
    role: string;
    department_name: string;
    manager_name: string | null;
    shift_name: string;
    timezone: string;
    flexible_schedule: number;
  };
  schedule: {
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
  };
  currentLog: {
    id: string;
    workday_status_code: string;
    workday_status_state: string;
    submission_status: string;
    submitted_at: string | null;
  } | null;
  history: Array<{
    id: string;
    log_date: string;
    workday_status_code: string;
    submission_status: string;
    entry_count: number;
    work_completed: string;
  }>;
  flags: Array<{
    id: string;
    flag_date: string;
    flag_type: string;
    reason: string;
    severity: string;
    status: string;
    employee_response: string;
  }>;
  notifications: Array<{
    id: string;
    channel: string;
    subject: string;
    message: string;
    delivery_status: string;
    created_at: string;
  }>;
  leaves: Array<{
    id: string;
    start_date: string;
    end_date: string;
    leave_type: string;
    approval_status: string;
    reason: string;
  }>;
  pendingFollowUps: Array<{
    id: string;
    log_date: string;
    title: string;
    category_name: string;
    customer_project_event: string;
    follow_up_details: string;
  }>;
}

export function EmployeePortalView({
  portal,
  onOpenDailyLog,
  onRefresh,
}: {
  portal: PortalData;
  onOpenDailyLog: (date?: string) => void;
  onRefresh: () => void;
}) {
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    start_date: portal.schedule.date,
    end_date: portal.schedule.date,
    leave_type: "Casual Leave",
    reason: "",
  });
  const [saving, setSaving] = useState(false);

  const { employee, schedule, currentLog, history, flags, notifications, leaves, pendingFollowUps } = portal;

  const openFlags = flags.filter((f) => f.status !== "resolved");

  async function submitFlagResponse(flagId: string) {
    const text = (replyText[flagId] || "").trim();
    if (!text) return;
    setSaving(true);
    try {
      await fetch("/api/flags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flagId, employee_response: text }),
      });
      setReplyText((prev) => ({ ...prev, [flagId]: "" }));
      onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function submitLeaveRequest(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "leave_request",
          employee_id: employee.id,
          ...leaveForm,
        }),
      });
      setLeaveOpen(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  }

  const reportingBadge = !schedule.reportingRequired ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
      <CheckCircle2 className="h-3.5 w-3.5 text-slate-500" />
      Exempt ({schedule.suppressionReason})
    </span>
  ) : currentLog?.submission_status === "submitted" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5" />
      Submitted
    </span>
  ) : currentLog ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
      <Clock className="h-3.5 w-3.5" />
      Draft Saved — Pending Submission
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
      <AlertTriangle className="h-3.5 w-3.5" />
      Pending Daily Work Log
    </span>
  );

  return (
    <div className="space-y-6">
      {/* Top Profile & Today Status */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <User className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-slate-900">{employee.name}</h1>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    {employee.employee_code}
                  </span>
                </div>
                <p className="text-sm text-slate-500">{employee.email}</p>
                <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-800">Department:</span>{" "}
                    {employee.department_name}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Reporting Manager:</span>{" "}
                    {employee.manager_name || "Executive"}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Shift:</span> {employee.shift_name}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Timezone:</span>{" "}
                    {schedule.timezone} {employee.flexible_schedule ? "(Flexible)" : ""}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenDailyLog(schedule.date)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <FileText className="h-4 w-4" />
              {currentLog ? "Open Today's Work Log" : "Start Today's Work Log"}
            </button>
          </div>
        </div>

        {/* Today's Reporting Compliance Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Today ({schedule.date})
            </span>
            {reportingBadge}
          </div>
          <div className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Workday Status</span>
              <span className="font-medium capitalize text-slate-900">
                {(currentLog?.workday_status_code || "regular").replace(/_/g, " ")} (
                {currentLog?.workday_status_state || "declared"})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Shift Hours</span>
              <span className="font-medium text-slate-900">
                {schedule.shiftStart} – {schedule.shiftEnd}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Reporting Deadline</span>
              <span className="font-semibold text-indigo-700">
                {schedule.deadlineTime} (Grace: {schedule.graceEndTime})
              </span>
            </div>
            {schedule.hasPendingLeave && (
              <div className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                Pending leave request does not suppress today&apos;s reporting requirement until approved.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pending Requirements & Open Follow-ups */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Flags */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-rose-600" />
              <h2 className="text-base font-semibold text-slate-900">
                My Flags ({openFlags.length} open)
              </h2>
            </div>
          </div>
          {flags.length === 0 ? (
            <p className="text-sm text-slate-500">No flags on your account.</p>
          ) : (
            <div className="space-y-3">
              {flags.slice(0, 5).map((f) => (
                <div key={f.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase text-rose-700">
                      {f.flag_type.replace(/_/g, " ")} • {f.flag_date}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700 ring-1 ring-slate-200">
                      {f.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{f.reason}</p>
                  {f.employee_response && (
                    <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-600">
                      <span className="font-semibold">Your response:</span> {f.employee_response}
                    </p>
                  )}
                  {f.status !== "resolved" && (
                    <div className="mt-2.5 flex gap-2">
                      <input
                        type="text"
                        value={replyText[f.id] || ""}
                        onChange={(e) => setReplyText((p) => ({ ...p, [f.id]: e.target.value }))}
                        placeholder="Add explanation or context..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => submitFlagResponse(f.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Send className="h-3 w-3" />
                        Reply
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Open Follow-ups & Leave Requests */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Pending Follow-ups ({pendingFollowUps.length})
              </h2>
            </div>
            {pendingFollowUps.length === 0 ? (
              <p className="text-sm text-slate-500">No open follow-ups.</p>
            ) : (
              <div className="space-y-2.5">
                {pendingFollowUps.map((fu) => (
                  <div key={fu.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{fu.log_date}</span>
                      <span>{fu.customer_project_event || fu.category_name}</span>
                    </div>
                    <p className="mt-1 font-medium text-slate-900">{fu.title}</p>
                    <p className="text-xs text-slate-600">{fu.follow_up_details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Leave & Notifications */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-emerald-600" />
                <h2 className="text-base font-semibold text-slate-900">Leave &amp; Time-off</h2>
              </div>
              <button
                type="button"
                onClick={() => setLeaveOpen(!leaveOpen)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Request Leave
              </button>
            </div>

            {leaveOpen && (
              <form onSubmit={submitLeaveRequest} className="mb-4 space-y-2.5 rounded-xl bg-slate-50 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    required
                    value={leaveForm.start_date}
                    onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    required
                    value={leaveForm.end_date}
                    onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={leaveForm.leave_type}
                  onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option>Casual Leave</option>
                  <option>Sick Leave</option>
                  <option>Earned Leave</option>
                </select>
                <input
                  type="text"
                  placeholder="Reason (optional)"
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Submit Leave Request
                </button>
              </form>
            )}

            {leaves.length === 0 ? (
              <p className="text-sm text-slate-500">No leave requests recorded.</p>
            ) : (
              <div className="space-y-2">
                {leaves.slice(0, 3).map((l) => (
                  <div key={l.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-800">{l.leave_type}</span>
                      <span className="ml-2 text-slate-500">
                        {l.start_date} {l.end_date !== l.start_date ? `→ ${l.end_date}` : ""}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium capitalize ${
                        l.approval_status === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : l.approval_status === "pending"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {l.approval_status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Notifications & Reporting History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Recent Reporting History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2">Date</th>
                  <th className="pb-2">Workday Status</th>
                  <th className="pb-2">Entries</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 font-medium text-slate-900">{h.log_date}</td>
                    <td className="py-2.5 capitalize text-slate-600">
                      {h.workday_status_code.replace(/_/g, " ")}
                    </td>
                    <td className="py-2.5 text-slate-600">{h.entry_count}</td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          h.submission_status === "submitted"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {h.submission_status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDailyLog(h.log_date)}
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        View / Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Recent Notifications</h2>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <div className="space-y-2.5">
              {notifications.slice(0, 5).map((n) => (
                <div key={n.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      {n.channel === "teams_dm" ? "Teams DM" : "Outlook"}
                    </span>
                    <span className="text-slate-400">{n.delivery_status}</span>
                  </div>
                  <p className="mt-1 font-medium text-slate-700">{n.subject}</p>
                  <p className="mt-0.5 text-slate-500">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
