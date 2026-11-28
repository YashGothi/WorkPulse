import { cookies } from "next/headers";
import { SqliteEmployeeRepository } from "./repositories/employee.repository.ts";
import { SESSION_COOKIE, verifySessionToken } from "./security/session.ts";
import { canAccessEmployeePortalData, requireRole } from "./auth/rbac.ts";
import type { Employee } from "./types.ts";

export { SESSION_COOKIE, requireRole };

const employeeRepo = new SqliteEmployeeRepository();

export function getEmployeeById(id: string): Employee | null {
  return employeeRepo.findById(id);
}

/**
 * Returns the authenticated user from the signed HttpOnly session cookie,
 * or null when unauthenticated (requiring login/SSO).
 */
export async function getCurrentUser(): Promise<Employee | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const emp = employeeRepo.findById(payload.uid);
  if (!emp || emp.status !== "active") return null;
  return emp;
}

export function canAccessEmployeeData(actor: Employee, targetEmployeeId: string): boolean {
  const target = employeeRepo.findById(targetEmployeeId);
  if (!target) return false;
  return canAccessEmployeePortalData(actor, targetEmployeeId, target.manager_id);
}
