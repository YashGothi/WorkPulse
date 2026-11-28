"use client";

import React, { useEffect, useState } from "react";
import { Calendar, Clock, History, Plus, Settings, Tag } from "lucide-react";
import { EmployeeDirectorySection } from "./EmployeeDirectorySection";

export function ConfigAuditView() {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [newHoliday, setNewHoliday] = useState({ date: "", name: "" });
  const [newCategory, setNewCategory] = useState({ name: "", group_type: "work" });
  const [newShift, setNewShift] = useState({
    name: "",
    start_time: "09:30",
    end_time: "18:30",
    timezone: "Asia/Kolkata",
    reporting_window_minutes: 90,
    grace_period_minutes: 30,
  });

  async function loadAll() {
    const [cfgRes, ntfRes] = await Promise.all([fetch("/api/config"), fetch("/api/notifications")]);
    const [cfgJson, ntfJson] = await Promise.all([cfgRes.json(), ntfRes.json()]);
    setConfig(cfgJson);
    setAuditLogs(ntfJson.auditLogs || []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function createEntity(entity: string, payload: Record<string, unknown>) {
    await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity, ...payload }),
    });
    await loadAll();
  }

  async function toggleCategory(cat: Record<string, unknown>) {
    await fetch("/api/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "category",
        id: cat.id,
        is_active: !cat.is_active,
      }),
    });
    await loadAll();
  }

  async function toggleRule(rule: Record<string, unknown>) {
    await fetch("/api/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "notification_rule",
        id: rule.id,
        is_enabled: !rule.is_enabled,
        channel_primary: rule.channel_primary,
        channel_backup: rule.channel_backup,
        repeated_threshold_days: rule.repeated_threshold_days,
      }),
    });
    await loadAll();
  }

  if (!config) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading configuration...
      </div>
    );
  }

  const shifts = (config.shifts || []) as Array<Record<string, unknown>>;
  const holidays = (config.holidays || []) as Array<Record<string, unknown>>;
  const categories = (config.categories || []) as Array<Record<string, unknown>>;
  const rules = (config.notificationRules || []) as Array<Record<string, unknown>>;
  const employees = (config.employees || []) as Array<Record<string, unknown>>;
  const departments = (config.departments || []) as Array<{ id: string; name: string }>;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-indigo-600" />
          <h1 className="text-xl font-bold text-slate-900">
            Configurable Rules, Schedules &amp; Audit Trail
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          HR/Admin and System Administrators can update shifts, deadlines, grace periods, holidays, activity categories, and notification rules without a software release.
        </p>
      </div>

      <EmployeeDirectorySection
        employees={employees}
        departments={departments}
        shifts={shifts as Array<{ id: string; name: string }>}
        onCreated={loadAll}
      />

      {/* Shifts & Deadlines */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">Shifts &amp; Reporting Windows</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {shifts.map((s) => (
            <div key={String(s.id)} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="font-semibold text-slate-900">{String(s.name)}</div>
              <div className="mt-1 text-slate-600">
                Hours: {String(s.start_time)} – {String(s.end_time)} ({String(s.timezone)})
              </div>
              <div className="mt-0.5 text-slate-500">
                Window: +{String(s.reporting_window_minutes)}m | Grace: +{String(s.grace_period_minutes)}m | External Window: {String(s.external_submission_window_hours)}h
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newShift.name) return;
            createEntity("shift", newShift);
            setNewShift({ ...newShift, name: "" });
          }}
          className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-6"
        >
          <input
            type="text"
            placeholder="New shift name"
            value={newShift.name}
            onChange={(e) => setNewShift({ ...newShift, name: e.target.value })}
            className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <input
            type="time"
            value={newShift.start_time}
            onChange={(e) => setNewShift({ ...newShift, start_time: e.target.value })}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
          />
          <input
            type="time"
            value={newShift.end_time}
            onChange={(e) => setNewShift({ ...newShift, end_time: e.target.value })}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
          />
          <input
            type="text"
            value={newShift.timezone}
            onChange={(e) => setNewShift({ ...newShift, timezone: e.target.value })}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add Shift
          </button>
        </form>
      </div>

      {/* Holidays & Categories */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-semibold text-slate-900">Holiday Calendar</h2>
          </div>
          <div className="space-y-2">
            {holidays.map((h) => (
              <div key={String(h.id)} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span className="font-semibold text-slate-800">{String(h.name)}</span>
                <span className="text-slate-500">{String(h.date)}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newHoliday.date || !newHoliday.name) return;
              createEntity("holiday", newHoliday);
              setNewHoliday({ date: "", name: "" });
            }}
            className="mt-3 flex gap-2"
          >
            <input
              type="date"
              value={newHoliday.date}
              onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Holiday name"
              value={newHoliday.name}
              onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
              Add
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Tag className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Activity Categories ({categories.length})
            </h2>
          </div>
          <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
            {categories.map((c) => (
              <button
                key={String(c.id)}
                type="button"
                onClick={() => toggleCategory(c)}
                title="Click to toggle active/inactive"
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  c.is_active
                    ? "bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                    : "bg-slate-100 text-slate-400 line-through hover:bg-slate-200"
                }`}
              >
                {String(c.name)}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newCategory.name) return;
              createEntity("category", newCategory);
              setNewCategory({ name: "", group_type: "work" });
            }}
            className="mt-3 flex gap-2"
          >
            <input
              type="text"
              placeholder="New category name"
              value={newCategory.name}
              onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <select
              value={newCategory.group_type}
              onChange={(e) => setNewCategory({ ...newCategory, group_type: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="work">Work</option>
              <option value="meeting">Meeting</option>
              <option value="external">External</option>
              <option value="support">Support</option>
              <option value="other">Other</option>
            </select>
            <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
              Add
            </button>
          </form>
        </div>
      </div>

      {/* Notification Rules */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Notification &amp; Escalation Rules</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rules.map((r) => (
            <div key={String(r.id)} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{String(r.name)}</div>
                <div className="text-slate-500">
                  Primary: Teams DM • Backup: Outlook
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleRule(r)}
                className={`rounded-full px-3 py-1 font-semibold ${
                  r.is_enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                }`}
              >
                {r.is_enabled ? "Enabled" : "Disabled"}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Trail */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-600" />
          <h2 className="text-base font-semibold text-slate-900">Audit Trail</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="pb-2">Timestamp</th>
                <th className="pb-2">Actor</th>
                <th className="pb-2">Entity</th>
                <th className="pb-2">Action</th>
                <th className="pb-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.slice(0, 20).map((a) => (
                <tr key={String(a.id)}>
                  <td className="py-2 text-slate-400">{String(a.created_at)}</td>
                  <td className="py-2 font-medium text-slate-900">{String(a.actor_name)}</td>
                  <td className="py-2 text-slate-600">
                    {String(a.entity_type)} ({String(a.entity_id)})
                  </td>
                  <td className="py-2 font-semibold text-indigo-700">{String(a.action)}</td>
                  <td className="py-2 font-mono text-[11px] text-slate-500">{String(a.changes_json)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
