import test from "node:test";
import assert from "node:assert/strict";
import {
  canAccessEmployeePortalData,
  canViewPortalTab,
  getDefaultTabForRole,
} from "../auth/rbac.ts";

test("strictly isolates HR from Employee Portal and Employees from HR/Manager/CEO", () => {
  // HR cannot see Employee Portal or Daily Log
  assert.equal(canViewPortalTab("hr_admin", "portal"), false);
  assert.equal(canViewPortalTab("hr_admin", "daily_log"), false);
  assert.equal(canViewPortalTab("hr_admin", "hr_admin"), true);
  assert.equal(canViewPortalTab("hr_admin", "config_audit"), true);

  // Employee cannot see HR, Manager, CEO, or Settings
  assert.equal(canViewPortalTab("employee", "portal"), true);
  assert.equal(canViewPortalTab("employee", "daily_log"), true);
  assert.equal(canViewPortalTab("employee", "hr_admin"), false);
  assert.equal(canViewPortalTab("employee", "manager"), false);
  assert.equal(canViewPortalTab("employee", "ceo"), false);
  assert.equal(canViewPortalTab("employee", "config_audit"), false);

  // CEO sees executive dashboard only (+ flags)
  assert.equal(canViewPortalTab("ceo", "ceo"), true);
  assert.equal(canViewPortalTab("ceo", "portal"), false);
  assert.equal(canViewPortalTab("ceo", "hr_admin"), false);

  assert.equal(getDefaultTabForRole("hr_admin"), "hr_admin");
  assert.equal(getDefaultTabForRole("employee"), "portal");
  assert.equal(getDefaultTabForRole("manager"), "manager");
  assert.equal(getDefaultTabForRole("ceo"), "ceo");
});

test("enforces employee portal data access boundaries", () => {
  const emp = { id: "emp_1", role: "employee" as const };
  const mgr = { id: "mgr_1", role: "manager" as const };
  const ceo = { id: "ceo_1", role: "ceo" as const };

  assert.equal(canAccessEmployeePortalData(emp, "emp_1", "mgr_1"), true);
  assert.equal(canAccessEmployeePortalData(emp, "emp_2", "mgr_1"), false);
  assert.equal(canAccessEmployeePortalData(mgr, "emp_1", "mgr_1"), true);
  assert.equal(canAccessEmployeePortalData(mgr, "emp_2", "mgr_2"), false);
  assert.equal(canAccessEmployeePortalData(ceo, "emp_1", "mgr_1"), false);
});
