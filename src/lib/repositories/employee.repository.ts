import crypto from "node:crypto";
import { getDb } from "../db.ts";
import type {
  CreateEmployeeInput,
  EmployeeAuthRecord,
  IEmployeeRepository,
  PasswordResetRecord,
} from "./interfaces.ts";

export class SqliteEmployeeRepository implements IEmployeeRepository {
  findById(id: string): EmployeeAuthRecord | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT e.*, d.name as department_name, m.name as manager_name, s.name as shift_name
         FROM employees e
         LEFT JOIN departments d ON d.id = e.department_id
         LEFT JOIN employees m ON m.id = e.manager_id
         LEFT JOIN shifts s ON s.id = e.shift_id
         WHERE e.id = ?`
      )
      .get(id) as unknown as EmployeeAuthRecord | undefined;
    return row ?? null;
  }

  findByEmail(email: string): EmployeeAuthRecord | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT e.*, d.name as department_name, m.name as manager_name, s.name as shift_name
         FROM employees e
         LEFT JOIN departments d ON d.id = e.department_id
         LEFT JOIN employees m ON m.id = e.manager_id
         LEFT JOIN shifts s ON s.id = e.shift_id
         WHERE lower(e.email) = lower(?)`
      )
      .get(email.trim()) as unknown as EmployeeAuthRecord | undefined;
    return row ?? null;
  }

  createEmployee(input: CreateEmployeeInput): EmployeeAuthRecord {
    const db = getDb();
    db.prepare(
      `INSERT INTO employees (
        id, employee_code, name, email, password_hash, role,
        department_id, shift_id, timezone, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    ).run(
      input.id,
      input.employee_code,
      input.name,
      input.email.toLowerCase().trim(),
      input.password_hash,
      input.role,
      input.department_id,
      input.shift_id,
      input.timezone
    );

    const created = this.findById(input.id);
    if (!created) throw new Error("Failed to load created employee");
    return created;
  }

  updatePasswordHash(employeeId: string, passwordHash: string): void {
    const db = getDb();
    db.prepare("UPDATE employees SET password_hash = ? WHERE id = ?").run(
      passwordHash,
      employeeId
    );
  }

  createPasswordReset(employeeId: string, token: string, expiresAtIso: string): void {
    const db = getDb();
    db.prepare(
      `INSERT INTO password_resets (id, employee_id, token, expires_at, used)
       VALUES (?, ?, ?, ?, 0)`
    ).run(`pwr_${crypto.randomUUID().slice(0, 8)}`, employeeId, token, expiresAtIso);
  }

  findValidPasswordReset(token: string): PasswordResetRecord | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT * FROM password_resets
         WHERE token = ? AND used = 0 AND expires_at > datetime('now')
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(token.trim()) as unknown as PasswordResetRecord | undefined;
    return row ?? null;
  }

  markPasswordResetUsed(id: string): void {
    const db = getDb();
    db.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").run(id);
  }
}
