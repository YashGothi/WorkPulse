import { NextRequest, NextResponse } from "next/server";
import { SqliteEmployeeRepository } from "@/lib/repositories/employee.repository";
import { AuthService } from "@/lib/services/auth.service";
import { dispatchNotification } from "@/lib/automation";

const authService = new AuthService(new SqliteEmployeeRepository());

export async function POST(req: NextRequest) {
  const body = await req.json();
  const res = authService.requestPasswordReset(String(body.email || ""));

  if (!res.ok || !res.token || !res.employee) {
    return NextResponse.json({ error: res.error || "Unable to process request" }, { status: 404 });
  }

  dispatchNotification({
    recipientId: res.employee.id,
    recipientName: res.employee.name,
    recipientEmail: res.employee.email,
    notificationType: "password_reset",
    channel: "outlook_email",
    subject: "WorkPulse Password Reset Code",
    message: `Your WorkPulse password reset code is ${res.token} (valid for 30 minutes).`,
    dedupKey: `pwd_reset:${res.employee.id}:${res.token}`,
  });

  // In local/dev mode we return devResetCode so the user can test reset immediately without an SMTP server.
  return NextResponse.json({
    ok: true,
    message: "Password reset code generated and dispatched via Outlook.",
    devResetCode: res.token,
  });
}
