"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Plus, Save, Send, Trash2 } from "lucide-react";
import type { ActivityCategory, WorkdayStatusOption } from "@/lib/types";

interface EntryDraft {
  id?: string;
  category_id: string;
  category_name: string;
  title: string;
  description: string;
  customer_project_event: string;
  start_time: string;
  end_time: string;
  duration_minutes: string;
  status: string;
  deliverable_outcome: string;
  follow_up_required: boolean;
  follow_up_details: string;
  follow_up_status: "open" | "completed";
  attachment_link: string;
  meeting_type: string;
  participants_team: string;
  external_type: string;
  external_metadata: {
    customer_site?: string;
    purpose?: string;
    destination?: string;
    travel_dates?: string;
    event_name?: string;
    location?: string;
    participation_type?: string;
    resolution?: string;
    deployment_activity?: string;
  };
  external_declared_in_advance: boolean;
  external_summary_completed: boolean;
}

function emptyEntry(categories: ActivityCategory[]): EntryDraft {
  const first = categories[0] ?? { id: "cat_proj", name: "Project / Technical Work" };
  return {
    category_id: first.id,
    category_name: first.name,
    title: "",
    description: "",
    customer_project_event: "",
    start_time: "",
    end_time: "",
    duration_minutes: "",
    status: "Completed",
    deliverable_outcome: "",
    follow_up_required: false,
    follow_up_details: "",
    follow_up_status: "open",
    attachment_link: "",
    meeting_type: "",
    participants_team: "",
    external_type: "",
    external_metadata: {},
    external_declared_in_advance: false,
    external_summary_completed: true,
  };
}

export function DailyWorkLogView({
  employeeId,
  initialDate,
  categories,
  workdayStatuses,
  onSaved,
}: {
  employeeId: string;
  initialDate: string;
  categories: ActivityCategory[];
  workdayStatuses: WorkdayStatusOption[];
  onSaved: () => void;
}) {
  const [logDate, setLogDate] = useState(initialDate);
  const [workdayStatusCode, setWorkdayStatusCode] = useState("regular");
  const [workdayStatusState, setWorkdayStatusState] = useState("declared");
  const [submissionStatus, setSubmissionStatus] = useState<"draft" | "submitted">("draft");

  const [summary, setSummary] = useState({
    work_completed: "",
    work_in_progress: "",
    pending_work: "",
    blockers: "",
    dependencies: "",
    follow_ups_summary: "",
    tomorrows_priorities: "",
  });

  const [entries, setEntries] = useState<EntryDraft[]>([emptyEntry(categories)]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setBanner(null);
      try {
        const res = await fetch(`/api/portal?employeeId=${employeeId}&date=${logDate}`);
        const data = await res.json();
        if (!active) return;
        if (data.currentLog) {
          setWorkdayStatusCode(data.currentLog.workday_status_code || "regular");
          setWorkdayStatusState(data.currentLog.workday_status_state || "declared");
          setSubmissionStatus(data.currentLog.submission_status || "draft");
          setSummary({
            work_completed: data.currentLog.work_completed || "",
            work_in_progress: data.currentLog.work_in_progress || "",
            pending_work: data.currentLog.pending_work || "",
            blockers: data.currentLog.blockers || "",
            dependencies: data.currentLog.dependencies || "",
            follow_ups_summary: data.currentLog.follow_ups_summary || "",
            tomorrows_priorities: data.currentLog.tomorrows_priorities || "",
          });
        } else {
          setWorkdayStatusCode("regular");
          setWorkdayStatusState("declared");
          setSubmissionStatus("draft");
          setSummary({
            work_completed: "",
            work_in_progress: "",
            pending_work: "",
            blockers: "",
            dependencies: "",
            follow_ups_summary: "",
            tomorrows_priorities: "",
          });
        }

        if (Array.isArray(data.entries) && data.entries.length > 0) {
          setEntries(
            data.entries.map((e: Record<string, unknown>) => {
              let parsedMeta = {};
              if (typeof e.external_metadata === "string" && e.external_metadata) {
                try {
                  parsedMeta = JSON.parse(e.external_metadata);
                } catch {
                  parsedMeta = {};
                }
              }
              return {
                id: String(e.id),
                category_id: String(e.category_id),
                category_name: String(e.category_name),
                title: String(e.title || ""),
                description: String(e.description || ""),
                customer_project_event: String(e.customer_project_event || ""),
                start_time: String(e.start_time || ""),
                end_time: String(e.end_time || ""),
                duration_minutes: e.duration_minutes ? String(e.duration_minutes) : "",
                status: String(e.status || "Completed"),
                deliverable_outcome: String(e.deliverable_outcome || ""),
                follow_up_required: Boolean(e.follow_up_required),
                follow_up_details: String(e.follow_up_details || ""),
                follow_up_status: e.follow_up_status === "completed" ? "completed" : "open",
                attachment_link: String(e.attachment_link || ""),
                meeting_type: String(e.meeting_type || ""),
                participants_team: String(e.participants_team || ""),
                external_type: String(e.external_type || ""),
                external_metadata: parsedMeta,
                external_declared_in_advance: Boolean(e.external_declared_in_advance),
                external_summary_completed: e.external_summary_completed !== 0,
              };
            })
          );
        } else {
          setEntries([emptyEntry(categories)]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [employeeId, logDate, categories]);

  function updateEntry(index: number, patch: Partial<EntryDraft>) {
    setEntries((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  async function saveLog(targetStatus: "draft" | "submitted") {
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: employeeId,
          log_date: logDate,
          workday_status_code: workdayStatusCode,
          workday_status_state: workdayStatusState,
          submission_status: targetStatus,
          ...summary,
          entries: entries.map((e) => ({
            ...e,
            duration_minutes: e.duration_minutes ? Number(e.duration_minutes) : null,
            external_type: e.external_type || null,
          })),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        setBanner(`Error: ${err.error || "Failed to save log"}`);
        return;
      }
      setSubmissionStatus(targetStatus);
      setBanner(
        targetStatus === "submitted"
          ? "Daily Work Log submitted! Audit trail updated and any missing-log flags resolved."
          : "Draft saved."
      );
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Daily Work Log</h1>
          <p className="text-sm text-slate-500">
            Lightweight activity reporting — document work, meetings, customer interactions &amp; external activities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          />
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
              submissionStatus === "submitted"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            {submissionStatus}
          </span>
        </div>
      </div>

      {banner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {/* Workday Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">
          Workday Status
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Select Work Arrangement
            </label>
            <select
              value={workdayStatusCode}
              onChange={(e) => setWorkdayStatusCode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {workdayStatuses.map((ws) => (
                <option key={ws.id} value={ws.code}>
                  {ws.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Status Verification State
            </label>
            <select
              value={workdayStatusState}
              onChange={(e) => setWorkdayStatusState(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm capitalize"
            >
              <option value="declared">Declared</option>
              <option value="approved">Approved</option>
              <option value="verified">Verified</option>
            </select>
          </div>
        </div>
      </div>

      {/* Activity Entries */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Activity Entries ({entries.length})
          </h2>
          <button
            type="button"
            onClick={() => setEntries((prev) => [...prev, emptyEntry(categories)])}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Activity
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading daily log...
          </div>
        ) : (
          entries.map((entry, idx) => {
            const cat = categories.find((c) => c.id === entry.category_id);
            const isMeeting = cat?.group_type === "meeting";
            const isExternal = cat?.group_type === "external" || cat?.group_type === "support";

            return (
              <div key={idx} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Activity #{idx + 1}
                  </span>
                  {entries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEntries((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Activity Category *
                    </label>
                    <select
                      value={entry.category_id}
                      onChange={(e) => {
                        const selected = categories.find((c) => c.id === e.target.value);
                        let extType = entry.external_type;
                        if (selected?.id === "cat_site") extType = "customer_visit";
                        else if (selected?.id === "cat_deploy") extType = "deployment";
                        else if (selected?.id === "cat_travel") extType = "travel";
                        else if (selected?.id === "cat_event") extType = "event";
                        else if (selected?.id === "cat_support" || selected?.id === "cat_trouble") extType = "support";
                        else if (selected?.group_type !== "external") extType = "";

                        updateEntry(idx, {
                          category_id: e.target.value,
                          category_name: selected?.name || "",
                          external_type: extType,
                        });
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Activity Title *
                    </label>
                    <input
                      type="text"
                      value={entry.title}
                      onChange={(e) => updateEntry(idx, { title: e.target.value })}
                      placeholder="e.g. Implemented schedule-aware compliance engine"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={entry.description}
                      onChange={(e) => updateEntry(idx, { description: e.target.value })}
                      placeholder="Brief summary of what was done..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Customer / Project / Event (Optional)
                    </label>
                    <input
                      type="text"
                      value={entry.customer_project_event}
                      onChange={(e) => updateEntry(idx, { customer_project_event: e.target.value })}
                      placeholder="e.g. FinCore India / WorkPulse"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Start</label>
                      <input
                        type="time"
                        value={entry.start_time}
                        onChange={(e) => updateEntry(idx, { start_time: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">End</label>
                      <input
                        type="time"
                        value={entry.end_time}
                        onChange={(e) => updateEntry(idx, { end_time: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Mins</label>
                      <input
                        type="number"
                        min={0}
                        value={entry.duration_minutes}
                        onChange={(e) => updateEntry(idx, { duration_minutes: e.target.value })}
                        placeholder="60"
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Status</label>
                    <select
                      value={entry.status}
                      onChange={(e) => updateEntry(idx, { status: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option>Completed</option>
                      <option>In Progress</option>
                      <option>Pending</option>
                      <option>Blocked</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Deliverable / Outcome (Optional)
                    </label>
                    <input
                      type="text"
                      value={entry.deliverable_outcome}
                      onChange={(e) => updateEntry(idx, { deliverable_outcome: e.target.value })}
                      placeholder="e.g. PR merged, POC demo delivered"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Attachment / Link (Optional)
                    </label>
                    <input
                      type="text"
                      value={entry.attachment_link}
                      onChange={(e) => updateEntry(idx, { attachment_link: e.target.value })}
                      placeholder="https://... or Ticket / PR ID"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-5">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={entry.follow_up_required}
                        onChange={(e) => updateEntry(idx, { follow_up_required: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      Follow-up Required
                    </label>
                  </div>

                  {entry.follow_up_required && (
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Follow-up Details
                      </label>
                      <input
                        type="text"
                        value={entry.follow_up_details}
                        onChange={(e) => updateEntry(idx, { follow_up_details: e.target.value })}
                        placeholder="Next steps and owner..."
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  )}

                  {/* Meeting-specific optional fields */}
                  {isMeeting && (
                    <div className="grid grid-cols-1 gap-3 rounded-xl bg-indigo-50/60 p-3.5 sm:col-span-2 sm:grid-cols-2 lg:col-span-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-indigo-900">
                          Meeting Type (Optional)
                        </label>
                        <input
                          type="text"
                          value={entry.meeting_type}
                          onChange={(e) => updateEntry(idx, { meeting_type: e.target.value })}
                          placeholder="Stand-up, Demo, Review, Support discussion..."
                          className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-indigo-900">
                          Participants / Team (Optional)
                        </label>
                        <input
                          type="text"
                          value={entry.participants_team}
                          onChange={(e) => updateEntry(idx, { participants_team: e.target.value })}
                          placeholder="e.g. Engineering & Customer IT"
                          className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {/* External work optional fields */}
                  {isExternal && (
                    <div className="space-y-3 rounded-xl bg-amber-50/70 p-3.5 sm:col-span-2 lg:col-span-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase text-amber-900">
                          External Activity Details
                        </span>
                        <div className="flex flex-wrap gap-4">
                          <label className="inline-flex items-center gap-1.5 text-xs text-amber-900">
                            <input
                              type="checkbox"
                              checked={entry.external_declared_in_advance}
                              onChange={(e) =>
                                updateEntry(idx, { external_declared_in_advance: e.target.checked })
                              }
                            />
                            Declared in advance
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs text-amber-900">
                            <input
                              type="checkbox"
                              checked={entry.external_summary_completed}
                              onChange={(e) =>
                                updateEntry(idx, { external_summary_completed: e.target.checked })
                              }
                            />
                            Detailed summary completed
                          </label>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <input
                          type="text"
                          value={entry.external_metadata.customer_site || ""}
                          onChange={(e) =>
                            updateEntry(idx, {
                              external_metadata: {
                                ...entry.external_metadata,
                                customer_site: e.target.value,
                              },
                            })
                          }
                          placeholder="Customer / Site / Location"
                          className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={entry.external_metadata.destination || ""}
                          onChange={(e) =>
                            updateEntry(idx, {
                              external_metadata: {
                                ...entry.external_metadata,
                                destination: e.target.value,
                              },
                            })
                          }
                          placeholder="Destination / Event Name (if travel/event)"
                          className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={entry.external_metadata.purpose || ""}
                          onChange={(e) =>
                            updateEntry(idx, {
                              external_metadata: {
                                ...entry.external_metadata,
                                purpose: e.target.value,
                              },
                            })
                          }
                          placeholder="Purpose / Resolution"
                          className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Daily Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Daily Summary</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Work Completed</label>
            <textarea
              rows={2}
              value={summary.work_completed}
              onChange={(e) => setSummary({ ...summary, work_completed: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Work in Progress</label>
            <textarea
              rows={2}
              value={summary.work_in_progress}
              onChange={(e) => setSummary({ ...summary, work_in_progress: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Pending Work</label>
            <textarea
              rows={2}
              value={summary.pending_work}
              onChange={(e) => setSummary({ ...summary, pending_work: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Blockers</label>
            <textarea
              rows={2}
              value={summary.blockers}
              onChange={(e) => setSummary({ ...summary, blockers: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Dependencies</label>
            <input
              type="text"
              value={summary.dependencies}
              onChange={(e) => setSummary({ ...summary, dependencies: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Follow-ups</label>
            <input
              type="text"
              value={summary.follow_ups_summary}
              onChange={(e) => setSummary({ ...summary, follow_ups_summary: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Tomorrow&apos;s Priorities (Optional)
            </label>
            <input
              type="text"
              value={summary.tomorrows_priorities}
              onChange={(e) => setSummary({ ...summary, tomorrows_priorities: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveLog("draft")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Save className="h-4 w-4" />
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveLog("submitted")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Send className="h-4 w-4" />
            Submit Daily Log
          </button>
        </div>
      </div>
    </div>
  );
}
