import crypto from "node:crypto";
import { getDb } from "./db";
import { evaluateEmployeeSchedule } from "./schedule";
import { NotificationDispatcher } from "./notifications/dispatcher";
import {
  OutlookNotificationChannel,
  SqliteNotificationRepository,
  TeamsNotificationChannel,
} from "./notifications/channels";
import type { Employee, NotificationChannel, Shift } from "./types";

interface SendNotificationInput {
  recipientId: string;
  recipientName: string;
  recipientEmail: string;
  notificationType: string;
  channel: NotificationChannel;
  subject: string;
  message: string;
  relatedFlagId?: string | null;
  dedupKey: string;
  simulateFailure?: boolean;
}

const defaultDispatcher = new NotificationDispatcher(
  new TeamsNotificationChannel(),
  new OutlookNotificationChannel(),
  new SqliteNotificationRepository()
);

/**
 * Sends a notification through Microsoft Graph (Teams DM / Outlook) via SOLID NotificationDispatcher
 * with deduplication and automatic Outlook fallback on Teams failure.
 */
export function dispatchNotification(input: SendNotificationInput): {
  sent: boolean;
  deduplicated: boolean;
  status: "sent" | "failed" | "suppressed";
} {
  if (input.channel === "outlook_email") {
    const outlookOnly = new NotificationDispatcher(
      new OutlookNotificationChannel(),
      null,
      new SqliteNotificationRepository()
    );
    const out = outlookOnly.dispatch(input);
    return { sent: out.sent, deduplicated: out.deduplicated, status: out.status };
  }
  const out = defaultDispatcher.dispatch(input);
  return { sent: out.sent, deduplicated: out.deduplicated, status: out.status };
}

/**
 * Evaluates reporting compliance for a target date, generates missing/incomplete/external/repeated flags,
 * and sends Teams DM (preferred) + Outlook backup reminders with deduplication & suppression after submission.
 */
export function runComplianceAutomation(targetDate: string): {
  date: string;
  flagsCreated: number;
  notificationsSent: number;
  notificationsDeduplicated: number;
  suppressedBySubmission: number;
} {
  const db = getDb();

  const employees = db
    .prepare("SELECT * FROM employees WHERE status = 'active' AND role != 'ceo'")
    .all() as unknown as Employee[];
  const shifts = db.prepare("SELECT * FROM shifts").all() as unknown as Shift[];
  const holidays = db
    .prepare("SELECT date, name, department_id FROM holidays WHERE is_active = 1")
    .all() as unknown as Array<{ date: string; name: string; department_id: string | null }>;
  const escalationRule = db
    .prepare("SELECT repeated_threshold_days, is_enabled FROM notification_rules WHERE rule_key = 'manager_escalation'")
    .get() as { repeated_threshold_days: number; is_enabled: number } | undefined;

  const thresholdDays = escalationRule?.repeated_threshold_days ?? 3;
  let flagsCreated = 0;
  let notificationsSent = 0;
  let notificationsDeduplicated = 0;
  let suppressedBySubmission = 0;

  for (const emp of employees) {
    const shift = shifts.find((s) => s.id === emp.shift_id) ?? shifts[0];
    const leaves = db
      .prepare("SELECT start_date, end_date, approval_status, leave_type FROM leave_requests WHERE employee_id = ?")
      .all(emp.id) as unknown as Array<{
        start_date: string;
        end_date: string;
        approval_status: string;
        leave_type: string;
      }>;

    const evalResult = evaluateEmployeeSchedule({
      employee: emp,
      shift,
      dateStr: targetDate,
      holidays,
      leaves,
    });

    if (!evalResult.reportingRequired) {
      suppressedBySubmission++;
      continue;
    }

    const log = db
      .prepare("SELECT * FROM daily_logs WHERE employee_id = ? AND log_date = ?")
      .get(emp.id, targetDate) as
      | {
          id: string;
          submission_status: string;
          workday_status_code: string;
          work_completed: string;
        }
      | undefined;

    if (log && log.submission_status === "submitted") {
      // Suppress reminder when submission is completed
      suppressedBySubmission++;

      // Check for incomplete external summary
      const pendingExternal = db
        .prepare(
          `SELECT id, title FROM activity_entries
           WHERE daily_log_id = ? AND external_type IS NOT NULL AND external_summary_completed = 0`
        )
        .all(log.id) as Array<{ id: string; title: string }>;

      for (const ext of pendingExternal) {
        const existingExtFlag = db
          .prepare(
            "SELECT id FROM flags WHERE employee_id = ? AND flag_date = ? AND flag_type = 'missing_external_summary'"
          )
          .get(emp.id, targetDate) as { id: string } | undefined;

        if (!existingExtFlag) {
          const flagId = `flg_${crypto.randomUUID().slice(0, 8)}`;
          db.prepare(
            `INSERT INTO flags (id, employee_id, flag_date, flag_type, reason, severity, status, notification_status)
             VALUES (?, ?, ?, 'missing_external_summary', ?, 'medium', 'notified', 'Teams DM sent')`
          ).run(
            flagId,
            emp.id,
            targetDate,
            `External activity "${ext.title}" is missing post-activity outcome summary.`
          );
          flagsCreated++;

          const res = dispatchNotification({
            recipientId: emp.id,
            recipientName: emp.name,
            recipientEmail: emp.email,
            notificationType: "external_summary",
            channel: "teams_dm",
            subject: "External Activity Summary Pending",
            message: `Hi ${emp.name}, please complete the detailed outcome summary for "${ext.title}" within ${evalResult.externalSummaryDeadlineHours}h.`,
            relatedFlagId: flagId,
            dedupKey: `ext_summary:${emp.id}:${targetDate}:${ext.id}`,
          });
          if (res.sent) notificationsSent++;
          if (res.deduplicated) notificationsDeduplicated++;
        }
      }
      continue;
    }

    // Missing or Draft (not submitted)
    const flagType = log ? "incomplete_daily_log" : "daily_log_missing";
    const reason = log
      ? `Daily Work Log for ${targetDate} is still in draft (not submitted by ${evalResult.graceEndTime} ${evalResult.timezone}).`
      : `Daily Work Log for ${targetDate} was not submitted within shift window (${evalResult.deadlineTime} + grace ${shift.grace_period_minutes}m).`;

    const existingFlag = db
      .prepare(
        "SELECT id FROM flags WHERE employee_id = ? AND flag_date = ? AND flag_type IN ('daily_log_missing','incomplete_daily_log')"
      )
      .get(emp.id, targetDate) as { id: string } | undefined;

    let flagId = existingFlag?.id;
    if (!existingFlag) {
      flagId = `flg_${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(
        `INSERT INTO flags (id, employee_id, flag_date, flag_type, reason, severity, status, notification_status)
         VALUES (?, ?, ?, ?, ?, 'high', 'notified', 'Teams DM sent')`
      ).run(flagId, emp.id, targetDate, flagType, reason);
      db.prepare(
        `INSERT INTO flag_history (id, flag_id, actor_id, actor_name, action, from_status, to_status, note)
         VALUES (?, ?, 'system', 'WorkPulse Automation', 'flag_created', NULL, 'notified', ?)`
      ).run(`fh_${crypto.randomUUID().slice(0, 8)}`, flagId, reason);
      flagsCreated++;
    }

    const teamsRes = dispatchNotification({
      recipientId: emp.id,
      recipientName: emp.name,
      recipientEmail: emp.email,
      notificationType: log ? "incomplete_report" : "missing_report",
      channel: "teams_dm",
      subject: log ? "Incomplete Daily Work Log" : "Missing Daily Work Log",
      message: `Hi ${emp.name}, ${reason}`,
      relatedFlagId: flagId,
      dedupKey: `${flagType}:${emp.id}:${targetDate}:teams_dm`,
    });
    if (teamsRes.sent) notificationsSent++;
    if (teamsRes.deduplicated) notificationsDeduplicated++;

    // Check repeated non-compliance
    const recentMissing = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM flags
         WHERE employee_id = ? AND flag_type IN ('daily_log_missing','incomplete_daily_log')
           AND status != 'resolved'`
      )
      .get(emp.id) as { cnt: number };

    if (recentMissing.cnt >= thresholdDays && emp.manager_id) {
      const manager = db
        .prepare("SELECT id, name, email FROM employees WHERE id = ?")
        .get(emp.manager_id) as { id: string; name: string; email: string } | undefined;

      const existingRepeated = db
        .prepare(
          "SELECT id FROM flags WHERE employee_id = ? AND flag_date = ? AND flag_type = 'repeated_non_compliance'"
        )
        .get(emp.id, targetDate) as { id: string } | undefined;

      if (!existingRepeated && manager) {
        const repFlagId = `flg_${crypto.randomUUID().slice(0, 8)}`;
        db.prepare(
          `INSERT INTO flags (id, employee_id, flag_date, flag_type, reason, severity, status, notification_status)
           VALUES (?, ?, ?, 'repeated_non_compliance', ?, 'high', 'escalated', ?)`
        ).run(
          repFlagId,
          emp.id,
          targetDate,
          `${recentMissing.cnt} unresolved reporting exceptions detected (threshold: ${thresholdDays}).`,
          `Escalated to ${manager.name}`
        );
        flagsCreated++;

        const escRes = dispatchNotification({
          recipientId: manager.id,
          recipientName: manager.name,
          recipientEmail: manager.email,
          notificationType: "manager_escalation",
          channel: "teams_dm",
          subject: `Escalation: Repeated Reporting Exception (${emp.name})`,
          message: `${emp.name} (${emp.employee_code}) has ${recentMissing.cnt} unresolved reporting exceptions.`,
          relatedFlagId: repFlagId,
          dedupKey: `escalation:${emp.id}:${targetDate}:teams_dm`,
        });
        if (escRes.sent) notificationsSent++;
        if (escRes.deduplicated) notificationsDeduplicated++;
      }
    }
  }

  return {
    date: targetDate,
    flagsCreated,
    notificationsSent,
    notificationsDeduplicated,
    suppressedBySubmission,
  };
}
