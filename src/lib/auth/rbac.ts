import type { Employee, UserRole } from "../types.ts";

export type PortalTab =
  | "portal"
  | "daily_log"
  | "manager"
  | "hr_admin"
  | "ceo"
  | "flags_notifications"
  | "config_audit";

/**
 * Strict role-to-portal mapping.
 * Ensures HR/Admin cannot access Employee Portal, Employees cannot access HR/Manager/CEO, etc.
 */
const ROLE_ALLOWED_TABS: Record<UserRole, readonly PortalTab[]> = {
  employee: ["portal", "daily_log", "flags_notifications"],
  manager: ["manager", "flags_notifications"],
  hr_admin: ["hr_admin", "flags_notifications", "config_audit"],
  ceo: ["ceo", "flags_notifications"],
  sys_admin: ["config_audit", "flags_notifications"],
};

export function getAllowedTabsForRole(role: UserRole): readonly PortalTab[] {
  return ROLE_ALLOWED_TABS[role] ?? [];
}

export function canViewPortalTab(role: UserRole, tab: PortalTab): boolean {
  return getAllowedTabsForRole(role).includes(tab);
}

export function getDefaultTabForRole(role: UserRole): PortalTab {
  return getAllowedTabsForRole(role)[0] ?? "portal";
}

export function requireRole(actor: Pick<Employee, "role">, allowed: readonly UserRole[]): boolean {
  return allowed.includes(actor.role);
}

/**
 * Strict data-access check for viewing an employee's personal portal/logs.
 * - Employees: only themselves
 * - Managers: only their direct reports
 * - HR/Admin: allowed for compliance inspection inside HR Dashboard
 * - CEO & SysAdmin: restricted from individual employee portal logs
 */
export function canAccessEmployeePortalData(
  actor: Pick<Employee, "id" | "role">,
  targetEmployeeId: string,
  targetManagerId: string | null
): boolean {
  if (actor.role === "employee") {
    return actor.id === targetEmployeeId;
  }
  if (actor.role === "manager") {
    return targetManagerId === actor.id;
  }
  if (actor.role === "hr_admin") {
    return true;
  }
  return false;
}
