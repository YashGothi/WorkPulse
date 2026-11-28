import test from "node:test";
import assert from "node:assert/strict";
import { AuthService } from "../services/auth.service.ts";
import type {
  CreateEmployeeInput,
  EmployeeAuthRecord,
  IEmployeeRepository,
  PasswordResetRecord,
} from "../repositories/interfaces.ts";

class InMemoryEmployeeRepo implements IEmployeeRepository {
  private employees: EmployeeAuthRecord[] = [];
  private resets: PasswordResetRecord[] = [];

  findById(id: string): EmployeeAuthRecord | null {
    return this.employees.find((e) => e.id === id) ?? null;
  }

  findByEmail(email: string): EmployeeAuthRecord | null {
    return this.employees.find((e) => e.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  createEmployee(input: CreateEmployeeInput): EmployeeAuthRecord {
    const rec: EmployeeAuthRecord = {
      id: input.id,
      employee_code: input.employee_code,
      name: input.name,
      email: input.email,
      password_hash: input.password_hash,
      entra_oid: null,
      role: input.role,
      department_id: input.department_id,
      manager_id: null,
      shift_id: input.shift_id,
      timezone: input.timezone,
      flexible_schedule: 0,
      custom_start_time: null,
      custom_end_time: null,
      custom_working_days: null,
      status: "active",
    };
    this.employees.push(rec);
    return rec;
  }

  updatePasswordHash(employeeId: string, passwordHash: string): void {
    const emp = this.findById(employeeId);
    if (emp) emp.password_hash = passwordHash;
  }

  createPasswordReset(employeeId: string, token: string, expiresAtIso: string): void {
    this.resets.push({
      id: `pwr_${this.resets.length + 1}`,
      employee_id: employeeId,
      token,
      expires_at: expiresAtIso,
      used: 0,
    });
  }

  findValidPasswordReset(token: string): PasswordResetRecord | null {
    return this.resets.find((r) => r.token === token && r.used === 0) ?? null;
  }

  markPasswordResetUsed(id: string): void {
    const rec = this.resets.find((r) => r.id === id);
    if (rec) rec.used = 1;
  }
}

test("AuthService handles signup, duplicate check, login, SSO, and password reset", () => {
  const service = new AuthService(new InMemoryEmployeeRepo());

  const signupRes = service.signup({
    name: "Riya Kapoor",
    email: "riya@workpulse.io",
    password: "Secret123!",
    role: "hr_admin",
  });
  assert.equal(signupRes.ok, true);
  assert.equal(signupRes.employee?.role, "hr_admin");

  const dupRes = service.signup({
    name: "Riya Duplicate",
    email: "riya@workpulse.io",
    password: "Secret123!",
  });
  assert.equal(dupRes.ok, false);

  const badLogin = service.loginWithPassword("riya@workpulse.io", "WrongPass");
  assert.equal(badLogin.ok, false);

  const goodLogin = service.loginWithPassword("riya@workpulse.io", "Secret123!");
  assert.equal(goodLogin.ok, true);

  const ssoLogin = service.loginWithSso("riya@workpulse.io");
  assert.equal(ssoLogin.ok, true);

  const forgot = service.requestPasswordReset("riya@workpulse.io");
  assert.equal(forgot.ok, true);
  assert.ok(forgot.token);

  const reset = service.resetPassword(forgot.token!, "NewPass456!");
  assert.equal(reset.ok, true);

  const loginNew = service.loginWithPassword("riya@workpulse.io", "NewPass456!");
  assert.equal(loginNew.ok, true);
});
