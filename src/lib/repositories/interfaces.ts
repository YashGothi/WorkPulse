import type { Employee, UserRole } from "../types.ts";

export interface EmployeeAuthRecord extends Employee {
  password_hash: string | null;
}

export interface CreateEmployeeInput {
  id: string;
  employee_code: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  department_id: string;
  shift_id: string;
  timezone: string;
}

export interface PasswordResetRecord {
  id: string;
  employee_id: string;
  token: string;
  expires_at: string;
  used: number;
}

export interface IEmployeeRepository {
  findById(id: string): EmployeeAuthRecord | null;
  findByEmail(email: string): EmployeeAuthRecord | null;
  createEmployee(input: CreateEmployeeInput): EmployeeAuthRecord;
  updatePasswordHash(employeeId: string, passwordHash: string): void;
  createPasswordReset(employeeId: string, token: string, expiresAtIso: string): void;
  findValidPasswordReset(token: string): PasswordResetRecord | null;
  markPasswordResetUsed(id: string): void;
}
