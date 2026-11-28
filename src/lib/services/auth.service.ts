import crypto from "node:crypto";
import type { EmployeeAuthRecord, IEmployeeRepository } from "../repositories/interfaces.ts";
import { hashPassword, verifyPassword } from "../security/password.ts";
import type { UserRole } from "../types.ts";

export interface AuthResult {
  ok: boolean;
  employee?: EmployeeAuthRecord;
  error?: string;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  employeeCode?: string;
  departmentId?: string;
  role?: UserRole;
}

/**
 * Single Responsibility + Dependency Inversion:
 * Handles authentication, registration, SSO lookup, and password reset flows
 * using an abstract IEmployeeRepository.
 */
export class AuthService {
  private readonly repo: IEmployeeRepository;

  constructor(repo: IEmployeeRepository) {
    this.repo = repo;
  }

  signup(input: SignupInput): AuthResult {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    const password = input.password;

    if (!name || !email || !email.includes("@")) {
      return { ok: false, error: "Valid name and corporate email are required." };
    }
    if (!password || password.length < 6) {
      return { ok: false, error: "Password must be at least 6 characters." };
    }

    const existing = this.repo.findByEmail(email);
    if (existing) {
      return { ok: false, error: "An account with this email already exists." };
    }

    const allowedSignupRoles: UserRole[] = ["employee", "manager", "hr_admin", "ceo", "sys_admin"];
    const role: UserRole =
      input.role && allowedSignupRoles.includes(input.role) ? input.role : "employee";

    const id = `emp_${crypto.randomUUID().slice(0, 8)}`;
    const code =
      input.employeeCode?.trim() || `WP-${Math.floor(200 + Math.random() * 799)}`;

    const created = this.repo.createEmployee({
      id,
      employee_code: code,
      name,
      email,
      password_hash: hashPassword(password),
      role,
      department_id: input.departmentId || "dept_eng",
      shift_id: "shift_ist_day",
      timezone: "Asia/Kolkata",
    });

    return { ok: true, employee: created };
  }

  loginWithPassword(email: string, password: string): AuthResult {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { ok: false, error: "Email and password are required." };
    }

    const emp = this.repo.findByEmail(cleanEmail);
    if (!emp || emp.status !== "active") {
      return { ok: false, error: "Invalid email or password." };
    }
    if (!emp.password_hash || !verifyPassword(password, emp.password_hash)) {
      return { ok: false, error: "Invalid email or password." };
    }

    return { ok: true, employee: emp };
  }

  loginWithSso(employeeIdOrEmail: string): AuthResult {
    const emp = employeeIdOrEmail.includes("@")
      ? this.repo.findByEmail(employeeIdOrEmail)
      : this.repo.findById(employeeIdOrEmail);

    if (!emp || emp.status !== "active") {
      return { ok: false, error: "SSO account not found or inactive." };
    }
    return { ok: true, employee: emp };
  }

  requestPasswordReset(email: string): {
    ok: boolean;
    token?: string;
    employee?: EmployeeAuthRecord;
    error?: string;
  } {
    const emp = this.repo.findByEmail(email.trim().toLowerCase());
    if (!emp || emp.status !== "active") {
      return { ok: false, error: "No active account found for that email." };
    }

    const token = crypto.randomBytes(4).toString("hex").toUpperCase();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000)
      .toISOString()
      .replace("T", " ")
      .slice(0, 19);

    this.repo.createPasswordReset(emp.id, token, expiresAt);
    return { ok: true, token, employee: emp };
  }

  resetPassword(token: string, newPassword: string): { ok: boolean; error?: string } {
    if (!token.trim()) {
      return { ok: false, error: "Reset code is required." };
    }
    if (!newPassword || newPassword.length < 6) {
      return { ok: false, error: "New password must be at least 6 characters." };
    }

    const record = this.repo.findValidPasswordReset(token.trim().toUpperCase());
    if (!record) {
      return { ok: false, error: "Invalid or expired reset code." };
    }

    this.repo.updatePasswordHash(record.employee_id, hashPassword(newPassword));
    this.repo.markPasswordResetUsed(record.id);
    return { ok: true };
  }
}
