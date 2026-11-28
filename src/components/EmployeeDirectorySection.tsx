"use client";

import React, { useState } from "react";
import { CheckCircle2, Plus, UserPlus, Users } from "lucide-react";

interface EmployeeDirectoryProps {
  employees: Array<Record<string, unknown>>;
  departments: Array<{ id: string; name: string }>;
  shifts: Array<{ id: string; name: string }>;
  onCreated: () => void;
}

export function EmployeeDirectorySection({
  employees,
  departments,
  shifts,
  onCreated,
}: EmployeeDirectoryProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [form, setForm] = useState({
    employee_code: "",
    name: "",
    email: "",
    role: "employee",
    department_id: departments[0]?.id || "dept_eng",
    manager_id: "",
    shift_id: shifts[0]?.id || "shift_ist_day",
    timezone: "Asia/Kolkata",
    flexible_schedule: false,
    password: "",
  });

  const managers = employees.filter(
    (e) => e.role === "manager" || e.role === "hr_admin" || e.role === "ceo"
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "employee",
          ...form,
          manager_id: form.manager_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add employee.");
        return;
      }
      setSuccess(`Added ${form.name} (${form.employee_code}). They can now sign in.`);
      setForm({
        employee_code: "",
        name: "",
        email: "",
        role: "employee",
        department_id: departments[0]?.id || "dept_eng",
        manager_id: "",
        shift_id: shifts[0]?.id || "shift_ist_day",
        timezone: "Asia/Kolkata",
        flexible_schedule: false,
        password: "",
      });
      setOpen(false);
      onCreated();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Employee Directory ({employees.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen(!open);
            setError(null);
            setSuccess(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {open ? "Close Form" : "Add Employee"}
        </button>
      </div>

      {success && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {open && (
        <form
          onSubmit={handleSubmit}
          className="mb-5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Provision New Employee / Authority Account
          </div>
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Employee Code *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. WP-101"
                value={form.employee_code}
                onChange={(e) => setForm({ ...form, employee_code: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Priya Sharma"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Corporate Email *
              </label>
              <input
                type="email"
                required
                placeholder="priya@company.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Role *</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="employee">Employee</option>
                <option value="manager">Reporting Manager</option>
                <option value="hr_admin">HR / Admin</option>
                <option value="ceo">CEO / Management</option>
                <option value="sys_admin">System Admin</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Department *</label>
              <select
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Reporting Manager
              </label>
              <select
                value={form.manager_id}
                onChange={(e) => setForm({ ...form, manager_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">None / Top-level</option>
                {managers.map((m) => (
                  <option key={String(m.id)} value={String(m.id)}>
                    {String(m.name)} ({String(m.role)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Shift *</label>
              <select
                value={form.shift_id}
                onChange={(e) => setForm({ ...form, shift_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Timezone</label>
              <select
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="America/New_York">America/New_York (EST)</option>
                <option value="Europe/London">Europe/London (GMT/BST)</option>
                <option value="UTC">UTC</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Initial Password * (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Set initial password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.flexible_schedule}
                onChange={(e) => setForm({ ...form, flexible_schedule: e.target.checked })}
              />
              Flexible Schedule
            </label>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Employee
            </button>
          </div>
        </form>
      )}

      {employees.length === 0 ? (
        <p className="text-sm text-slate-500">
          No employees added yet. Click &ldquo;Add Employee&rdquo; to provision team members.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="pb-2">Code</th>
                <th className="pb-2">Name</th>
                <th className="pb-2">Email</th>
                <th className="pb-2">Role</th>
                <th className="pb-2">Department</th>
                <th className="pb-2">Manager</th>
                <th className="pb-2">Shift / TZ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => (
                <tr key={String(emp.id)}>
                  <td className="py-2 font-medium text-slate-700">{String(emp.employee_code)}</td>
                  <td className="py-2 font-semibold text-slate-900">{String(emp.name)}</td>
                  <td className="py-2 text-slate-600">{String(emp.email)}</td>
                  <td className="py-2 capitalize text-indigo-700">{String(emp.role).replace("_", " ")}</td>
                  <td className="py-2 text-slate-600">{String(emp.department_name || "")}</td>
                  <td className="py-2 text-slate-500">{String(emp.manager_name || "—")}</td>
                  <td className="py-2 text-slate-500">
                    {String(emp.shift_name || "")} ({String(emp.timezone)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
