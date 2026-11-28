import { NextRequest, NextResponse } from "next/server";
import { SqliteEmployeeRepository } from "@/lib/repositories/employee.repository";
import { AuthService } from "@/lib/services/auth.service";

const authService = new AuthService(new SqliteEmployeeRepository());

export async function POST(req: NextRequest) {
  const body = await req.json();
  const res = authService.resetPassword(
    String(body.token || ""),
    String(body.newPassword || "")
  );

  if (!res.ok) {
    return NextResponse.json({ error: res.error || "Password reset failed" }, { status: 400 });
  }
  return NextResponse.json({ ok: true, message: "Password updated. You can now sign in." });
}
