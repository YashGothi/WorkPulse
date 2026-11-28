import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { SqliteEmployeeRepository } from "@/lib/repositories/employee.repository";
import { AuthService } from "@/lib/services/auth.service";
import { signSessionToken } from "@/lib/security/session";

const authService = new AuthService(new SqliteEmployeeRepository());

export async function POST(req: NextRequest) {
  const body = await req.json();
  const result = authService.signup({
    name: String(body.name || ""),
    email: String(body.email || ""),
    password: String(body.password || ""),
    employeeCode: body.employeeCode ? String(body.employeeCode) : undefined,
    departmentId: body.departmentId ? String(body.departmentId) : undefined,
    role: body.role,
  });

  if (!result.ok || !result.employee) {
    return NextResponse.json({ error: result.error || "Signup failed" }, { status: 400 });
  }

  const token = signSessionToken(result.employee.id, result.employee.role);
  const res = NextResponse.json({
    ok: true,
    employee: {
      id: result.employee.id,
      name: result.employee.name,
      email: result.employee.email,
      role: result.employee.role,
    },
  });
  res.cookies.set(SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
