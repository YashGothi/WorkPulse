"use client";

import React, { useEffect, useState } from "react";
import { Bell, CheckCircle2, Flag, Play, RefreshCw, ShieldAlert } from "lucide-react";
import type { UserRole } from "@/lib/types";

export function FlagsNotificationsView({ role }: { role: UserRole }) {
  const [flags, setFlags] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canManage = role === "hr_admin" || role === "manager" || role === "sys_admin";

  async function loadData() {
    const [fRes, nRes] = await Promise.all([fetch("/api/flags"), fetch("/api/notifications")]);
    const [fJson, nJson] = await Promise.all([fRes.json(), nRes.json()]);
    setFlags(fJson.flags || []);
    setNotifications(nJson.notifications || []);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function updateFlag(flagId: string, status: string) {
    setBusy(true);
    try {
      await fetch("/api/flags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flagId,
          status,
          manager_follow_up: notes[flagId] || undefined,
          resolution_note: status === "resolved" ? notes[flagId] || "Resolved by reviewer" : undefined,
        }),
      });
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function triggerComplianceRun() {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_compliance" }),
      });
      const data = await res.json();
      if (data.result) {
        setStatusMsg(
          `Compliance check (${data.result.date}): ${data.result.flagsCreated} new flags, ${data.result.notificationsSent} notifications sent, ${data.result.notificationsDeduplicated} duplicates prevented, ${data.result.suppressedBySubmission} suppressed.`
        );
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function testChannel(simulateFailure: boolean) {
    setBusy(true);
    setStatusMsg(null);
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_channel", simulateFailure }),
      });
      setStatusMsg(
        simulateFailure
          ? "Simulated Teams DM failure -> Automatic Microsoft Outlook backup triggered and logged."
          : "Test Microsoft Teams DM notification sent and logged."
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Automated Flags &amp; Notifications</h1>
          <p className="text-sm text-slate-500">
            Compliance exceptions (not performance judgments), Teams DM primary alerts &amp; Outlook backup logs.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={triggerComplianceRun}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Play className="h-3.5 w-3.5" />
              Run Compliance Check
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => testChannel(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Test Teams DM
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => testChannel(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Simulate Teams Failure → Outlook
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Flags List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Flag className="h-4 w-4 text-rose-600" />
          <h2 className="text-base font-semibold text-slate-900">Flag Management ({flags.length})</h2>
        </div>

        <div className="space-y-3">
          {flags.map((f) => (
            <div key={String(f.id)} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{String(f.employee_name)}</span>
                  <span className="text-xs text-slate-500">
                    ({String(f.employee_code)} • {String(f.department_name)})
                  </span>
                  <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold uppercase text-rose-700">
                    {String(f.flag_type).replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">{String(f.flag_date)}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-800">
                    {String(f.status)}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-sm text-slate-700">{String(f.reason)}</p>

              {f.employee_response ? (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                  <span className="font-semibold">Employee Response:</span> {String(f.employee_response)}
                </p>
              ) : null}

              {f.manager_follow_up ? (
                <p className="mt-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs text-indigo-800">
                  <span className="font-semibold">Manager Follow-up:</span> {String(f.manager_follow_up)}
                </p>
              ) : null}

              {canManage && f.status !== "resolved" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={notes[String(f.id)] || ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [String(f.id)]: e.target.value }))}
                    placeholder="Manager follow-up / resolution note..."
                    className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateFlag(String(f.id), "acknowledged")}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Acknowledge
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateFlag(String(f.id), "escalated")}
                    className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Escalate
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateFlag(String(f.id), "resolved")}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Resolve
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Notification Delivery Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Bell className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Teams &amp; Outlook Notification Logs
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="pb-2">Recipient</th>
                <th className="pb-2">Channel</th>
                <th className="pb-2">Type</th>
                <th className="pb-2">Subject / Message</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <tr key={String(n.id)}>
                  <td className="py-2.5 font-medium text-slate-900">{String(n.recipient_name)}</td>
                  <td className="py-2.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium">
                      {n.channel === "teams_dm" ? "Teams DM" : "Outlook Email"}
                    </span>
                  </td>
                  <td className="py-2.5 text-slate-600">{String(n.notification_type)}</td>
                  <td className="py-2.5 text-slate-700">
                    <div className="font-semibold">{String(n.subject)}</div>
                    <div className="text-slate-500">{String(n.message)}</div>
                    {n.failure_reason ? (
                      <div className="text-rose-600">{String(n.failure_reason)}</div>
                    ) : null}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold capitalize ${
                        n.delivery_status === "sent"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {String(n.delivery_status)}
                    </span>
                  </td>
                  <td className="py-2.5 text-slate-400">{String(n.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
