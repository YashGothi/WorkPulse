import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../security/password.ts";
import { signSessionToken, verifySessionToken } from "../security/session.ts";

test("hashes and verifies passwords with unique random salts", () => {
  const hash1 = hashPassword("WorkPulse@2026");
  const hash2 = hashPassword("WorkPulse@2026");

  assert.notEqual(hash1, hash2);
  assert.equal(verifyPassword("WorkPulse@2026", hash1), true);
  assert.equal(verifyPassword("WorkPulse@2026", hash2), true);
  assert.equal(verifyPassword("WrongPassword", hash1), false);
  assert.equal(verifyPassword("WorkPulse@2026", "malformed"), false);
});

test("signs and verifies HMAC session tokens and rejects tampering or expiry", () => {
  const token = signSessionToken("emp_dev_1", "employee", 3600);
  const payload = verifySessionToken(token);
  assert.ok(payload);
  assert.equal(payload.uid, "emp_dev_1");
  assert.equal(payload.role, "employee");

  const tampered = token.slice(0, -2) + "XX";
  assert.equal(verifySessionToken(tampered), null);

  const expired = signSessionToken("emp_dev_1", "employee", -10);
  assert.equal(verifySessionToken(expired), null);
});
