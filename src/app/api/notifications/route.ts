import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { dispatchNotification, runComplianceAutomation } from "@/lib/automation";
import { getTodayInTimezone } from "@/lib/schedule";

export async function GET() {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const notifications =
    actor.role === "hr_admin" || actor.role === "sys_admin" || actor.role === "ceo"
      ? db.prepare("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100").all()
      : db.prepare("SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC LIMIT 50").all(actor.id);

  const auditLogs =
    actor.role === "hr_admin" || actor.role === "sys_admin"
      ? db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100").all()
      : db.prepare("SELECT * FROM audit_logs WHERE actor_id = ? ORDER BY created_at DESC LIMIT 50").all(actor.id);

  return NextResponse.json({ notifications, auditLogs });
}

export async function POST(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!requireRole(actor, ["hr_admin", "sys_admin", "manager"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  if (body.action === "run_compliance") {
    const targetDate = String(body.date || getTodayInTimezone("Asia/Kolkata"));
    const result = runComplianceAutomation(targetDate);
    return NextResponse.json({ ok: true, result });
  }

  if (body.action === "test_channel") {
    const simulateFailure = Boolean(body.simulateFailure);
    const key = `manual_test:${actor.id}:${Date.now()}`;
    const teams = dispatchNotification({
      recipientId: actor.id,
      recipientName: actor.name,
      recipientEmail: actor.email,
      notificationType: "test_notification",
      channel: "teams_dm",
      subject: "WorkPulse Teams Integration Test",
      message: "Test Teams DM notification from WorkPulse.",
      dedupKey: key,
      simulateFailure,
    });

    if (simulateFailure) {
      // Automatic Outlook backup when Teams fails
      dispatchNotification({
        recipientId: actor.id,
        recipientName: actor.name,
        recipientEmail: actor.email,
        notificationType: "test_notification_backup",
        channel: "outlook_email",
        subject: "WorkPulse Outlook Backup Notification",
        message: "Teams DM failed; delivered via Microsoft Outlook backup channel.",
        dedupKey: `${key}:backup`,
      });
    }

    return NextResponse.json({ ok: true, teams });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
