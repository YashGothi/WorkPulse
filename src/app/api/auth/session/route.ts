import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser, SESSION_COOKIE } from "@/lib/auth";
import { SqliteEmployeeRepository } from "@/lib/repositories/employee.repository";
import { AuthService } from "@/lib/services/auth.service";
import { signSessionToken } from "@/lib/security/session";

const authService = new AuthService(new SqliteEmployeeRepository());

export async function GET() {
  const user = await getCurrentUser();
  const db = getDb();
  const departments = db.prepare("SELECT id, name FROM departments ORDER BY name ASC").all();
  const ssoAccounts = db
    .prepare(
      `SELECT e.id, e.employee_code, e.name, e.email, e.role, d.name as department_name
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE e.status = 'active'
       ORDER BY
         CASE e.role
           WHEN 'employee' THEN 1
           WHEN 'manager' THEN 2
           WHEN 'hr_admin' THEN 3
           WHEN 'ceo' THEN 4
           WHEN 'sys_admin' THEN 5
         END, e.name`
    )
    .all();

  return NextResponse.json({
    user,
    departments,
    ssoAccounts,
    entraConfigured: Boolean(process.env.AZURE_AD_CLIENT_ID && process.env.AZURE_AD_TENANT_ID),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const mode = String(body.mode || "password");

  const result =
    mode === "sso"
      ? authService.loginWithSso(String(body.employeeId || body.email || ""))
      : authService.loginWithPassword(String(body.email || ""), String(body.password || ""));

  if (!result.ok || !result.employee) {
    return NextResponse.json({ error: result.error || "Authentication failed" }, { status: 401 });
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
