import crypto from "node:crypto";
import { getDb } from "./db";

export function recordAudit(params: {
  entityType: string;
  entityId: string;
  actorId: string;
  actorName: string;
  action: string;
  changes: Record<string, unknown>;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (id, entity_type, entity_id, actor_id, actor_name, action, changes_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `aud_${crypto.randomUUID().slice(0, 8)}`,
    params.entityType,
    params.entityId,
    params.actorId,
    params.actorName,
    params.action,
    JSON.stringify(params.changes)
  );
}
