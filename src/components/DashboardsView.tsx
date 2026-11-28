"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  Filter,
  Flag,
  MessageSquare,
  Users,
} from "lucide-react";
import { EmployeeDirectorySection } from "./EmployeeDirectorySection";

interface DashboardProps {
  mode: "manager" | "hr_admin" | "ceo";
  onInspectEmployee?: (employeeId: string) => void;
}

export function DashboardsView({ mode, onInspectEmployee }: DashboardProps) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [period, setPeriod] = useState<"weekly" | "monthly">("weekly");
  const [departmentId, setDepartmentId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [workdayStatus, setWorkdayStatus] = useState("");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [configMeta, setConfigMeta] = useState<{
    departments: Array<{ id: string; name: string }>;
    shifts: Array<{ id: string; name: string }>;
    employees: Array<Record<string, unknown>>;
    leaveRequests: Array<Record<string, unknown>>;
  }>({ departments: [], shifts: [], employees: [], leaveRequests: [] });

  async function loadAll() {
    const qs = new URLSearchParams({
      date,
      period,
      ...(departmentId ? { departmentId } : {}),
      ...(shiftId ? { shiftId } : {}),
      ...(workdayStatus ? { workdayStatus } : {}),
    });

    const [dashRes, logsRes, cfgRes] = await Promise.all([
      fetch(`/api/dashboards?${qs.toString()}`),
      fetch(`/api/logs?${qs.toString()}`),
      fetch("/api/config"),
    ]);
    const [dashJson, logsJson, cfgJson] = await Promise.all([
      dashRes.json(),
      logsRes.json(),
      cfgRes.json(),
    ]);
    setData(dashJson);
    setLogs(logsJson.logs || []);
    setConfigMeta({
      departments: cfgJson.departments || [],
      shifts: cfgJson.shifts || [],
      employees: cfgJson.employees || [],
      leaveRequests: cfgJson.leaveRequests || [],
    });
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, period, departmentId, shiftId, workdayStatus]);

  async function handleLeaveDecision(id: string, approval_status: "approved" | "rejected") {
    await fetch("/api/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "leave_approval", id, approval_status }),
    });
    loadAll();
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading dashboard metrics...
      </div>
    );
  }

  const overview = (data.overview || {}) as Record<string, number>;
  const employeeStatuses = (data.employeeStatuses || []) as Array<Record<string, unknown>>;
  const categoryBreakdown = (data.categoryBreakdown || []) as Array<{
    category_name: string;
    count: number;
    total_minutes: number;
  }>;
  const departmentSummary = (data.departmentSummary || []) as Array<{
    id: string;
    name: string;
    headcount: number;
    submitted_logs: number;
    open_flags: number;
  }>;
  const openBlockers = (data.openBlockers || []) as Array<Record<string, string>>;
  const openFollowUps = (data.openFollowUps || []) as Array<Record<string, string>>;

  const titleMap = {
    manager: "Reporting Manager Dashboard",
    hr_admin: "HR / Admin Organization Dashboard",
    ceo: "CEO / Executive Management Summary",
  };

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{titleMap[mode]}</h1>
            <p className="text-sm text-slate-500">
              {mode === "manager"
                ? "Team visibility, reporting compliance, blockers & customer follow-ups — zero task assignment required."
                : mode === "ceo"
                ? "High-level organizational compliance, work categories, external activity & blocker trends."
                : "Organization-wide reporting compliance, exception tracking, and leave verification."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
            />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as "weekly" | "monthly")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="weekly">Weekly Summary (7d)</option>
              <option value="monthly">Monthly Summary (30d)</option>
            </select>
            {mode !== "manager" && (
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="">All Departments</option>
                {configMeta.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
            {mode === "hr_admin" && (
              <>
                <select
                  value={shiftId}
                  onChange={(e) => setShiftId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="">All Shifts</option>
                  {configMeta.shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <a
                  href={`/api/dashboards?date=${date}&period=${period}&format=csv`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </a>
              </>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Scheduled" value={overview.scheduledCount ?? 0} icon={<Users className="h-4 w-4 text-slate-600" />} />
        <KpiCard label="Submitted" value={overview.submittedCount ?? 0} icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />} />
        <KpiCard label="Pending" value={overview.pendingCount ?? 0} icon={<AlertCircle className="h-4 w-4 text-amber-600" />} />
        <KpiCard label="Compliance" value={`${overview.complianceRate ?? 100}%`} icon={<Filter className="h-4 w-4 text-indigo-600" />} />
        <KpiCard label="Open Flags" value={overview.open_flags ?? 0} icon={<Flag className="h-4 w-4 text-rose-600" />} />
        <KpiCard label="Customer / Ext" value={(overview.customer_interactions ?? 0) + (overview.external_work ?? 0)} icon={<ExternalLink className="h-4 w-4 text-sky-600" />} />
      </div>

      {/* Secondary Activity Counters */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Meetings ({period})</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{overview.meetings ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Deployments ({period})</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{overview.deployments ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Open Follow-ups</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{overview.pending_follow_ups ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Active Blockers ({period})</p>
          <p className="mt-1 text-2xl font-bold text-rose-600">{overview.blockers_count ?? 0}</p>
        </div>
      </div>

      {/* Department & Category Breakdown (Great for CEO & HR) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Department Summary ({period})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2">Department</th>
                  <th className="pb-2">Headcount</th>
                  <th className="pb-2">Submitted Logs</th>
                  <th className="pb-2">Open Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departmentSummary.map((dept) => (
                  <tr key={dept.id}>
                    <td className="py-2.5 font-medium text-slate-900">{dept.name}</td>
                    <td className="py-2.5 text-slate-600">{dept.headcount}</td>
                    <td className="py-2.5 text-slate-600">{dept.submitted_logs}</td>
                    <td className="py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${dept.open_flags > 0 ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
                        {dept.open_flags}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Activity Category Breakdown ({period})
          </h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-sm text-slate-500">No activities logged in this period.</p>
          ) : (
            <div className="space-y-2.5">
              {categoryBreakdown.slice(0, 8).map((c) => (
                <div key={c.category_name} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                  <span className="font-medium text-slate-800">{c.category_name}</span>
                  <span className="text-xs font-semibold text-indigo-700">
                    {c.count} entries {c.total_minutes > 0 ? `• ${Math.round(c.total_minutes / 60)}h` : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Compliance Table (Manager & HR) */}
      {mode !== "ceo" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Daily Reporting Compliance ({date})
            </h2>
            <select
              value={workdayStatus}
              onChange={(e) => setWorkdayStatus(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
            >
              <option value="">All Workday Statuses</option>
              <option value="regular">Regular</option>
              <option value="customer_visit">Customer Visit</option>
              <option value="business_travel">Business Travel</option>
              <option value="deployment_support">Deployment / Support</option>
              <option value="leave">Leave</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2">Employee</th>
                  <th className="pb-2">Department</th>
                  <th className="pb-2">Shift / Timezone</th>
                  <th className="pb-2">Workday Status</th>
                  <th className="pb-2">Deadline</th>
                  <th className="pb-2">Reporting Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employeeStatuses.map((emp) => (
                  <tr key={String(emp.employee_id)}>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => onInspectEmployee?.(String(emp.employee_id))}
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        {String(emp.name)}
                      </button>
                      <div className="text-xs text-slate-500">{String(emp.employee_code)}</div>
                    </td>
                    <td className="py-2.5 text-slate-600">{String(emp.department_name)}</td>
                    <td className="py-2.5 text-xs text-slate-600">
                      <div>{String(emp.shift_name)}</div>
                      <div className="text-slate-400">{String(emp.timezone)}</div>
                    </td>
                    <td className="py-2.5 capitalize text-slate-700">
                      {String(emp.workday_status_code).replace(/_/g, " ")}
                      {emp.suppression_reason ? (
                        <div className="text-xs text-slate-400">{String(emp.suppression_reason)}</div>
                      ) : null}
                    </td>
                    <td className="py-2.5 text-xs font-medium text-slate-700">
                      {String(emp.deadline_time)}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          emp.submission_status === "submitted"
                            ? "bg-emerald-50 text-emerald-700"
                            : emp.submission_status === "exempt"
                            ? "bg-slate-100 text-slate-600"
                            : emp.submission_status === "draft"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {String(emp.submission_status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Blockers, Follow-ups, and Leave Approvals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-rose-600" />
            <h2 className="text-base font-semibold text-slate-900">Reported Blockers</h2>
          </div>
          {openBlockers.length === 0 ? (
            <p className="text-sm text-slate-500">No blockers reported.</p>
          ) : (
            <div className="space-y-2.5">
              {openBlockers.map((b, i) => (
                <div key={i} className="rounded-xl border border-rose-100 bg-rose-50/40 p-3 text-sm">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{b.employee_name}</span>
                    <span>{b.log_date}</span>
                  </div>
                  <p className="mt-1 text-slate-700">{b.blockers}</p>
                  {b.dependencies && (
                    <p className="mt-1 text-xs text-slate-500">Dependency: {b.dependencies}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            {mode === "hr_admin" ? "Leave Verification Queue" : "Open Team Follow-ups"}
          </h2>
          {mode === "hr_admin" ? (
            <div className="space-y-2.5">
              {configMeta.leaveRequests.slice(0, 6).map((lv) => (
                <div key={String(lv.id)} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {String(lv.employee_name)} • {String(lv.leave_type)}
                    </div>
                    <div className="text-slate-500">
                      {String(lv.start_date)} → {String(lv.end_date)} ({String(lv.approval_status)})
                    </div>
                  </div>
                  {lv.approval_status === "pending" && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLeaveDecision(String(lv.id), "approved")}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLeaveDecision(String(lv.id), "rejected")}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : openFollowUps.length === 0 ? (
            <p className="text-sm text-slate-500">No open follow-ups.</p>
          ) : (
            <div className="space-y-2.5">
              {openFollowUps.map((fu) => (
                <div key={fu.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{fu.employee_name}</span>
                    <span>{fu.log_date}</span>
                  </div>
                  <p className="mt-1 font-medium text-slate-900">{fu.title}</p>
                  <p className="text-xs text-slate-600">{fu.follow_up_details}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Team Daily Logs Feed (Manager) */}
      {mode === "manager" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Recent Team Daily Logs</h2>
          <div className="space-y-3">
            {logs.slice(0, 8).map((log) => (
              <div key={String(log.id)} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{String(log.employee_name)}</span>
                    <span className="ml-2 text-xs text-slate-500">{String(log.log_date)}</span>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                    {String(log.workday_status_code).replace(/_/g, " ")} • {String(log.submission_status)}
                  </span>
                </div>
                {log.work_completed ? (
                  <p className="mt-2 text-sm text-slate-700">
                    <span className="font-semibold">Completed:</span> {String(log.work_completed)}
                  </p>
                ) : null}
                {Array.isArray(log.entries) && log.entries.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(log.entries as Array<Record<string, unknown>>).map((e) => (
                      <span key={String(e.id)} className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
                        {String(e.category_name)}: {String(e.title)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {(mode === "hr_admin" || mode === "ceo") && (
        <EmployeeDirectorySection
          employees={configMeta.employees}
          departments={configMeta.departments}
          shifts={configMeta.shifts}
          onCreated={loadAll}
        />
      )}
    </div>
  );
}

function KpiCard({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold text-slate-900">{value}</div>
    </div>
  );
}
