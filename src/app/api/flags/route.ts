import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const flagType = searchParams.get("flagType");
  const departmentId = searchParams.get("departmentId");

  const where: string[] = ["1=1"];
  const params: string[] = [];

  if (actor.role === "employee") {
    where.push("f.employee_id = ?");
    params.push(actor.id);
  } else if (actor.role === "manager") {
    where.push("(e.manager_id = ? OR f.employee_id = ?)");
    params.push(actor.id, actor.id);
  }

  if (status) {
    where.push("f.status = ?");
    params.push(status);
  }
  if (flagType) {
    where.push("f.flag_type = ?");
    params.push(flagType);
  }
  if (departmentId) {
    where.push("e.department_id = ?");
    params.push(departmentId);
  }

  const db = getDb();
  const flags = db
    .prepare(
      `SELECT f.*, e.name as employee_name, e.employee_code, d.name as department_name, m.name as manager_name
       FROM flags f
       JOIN employees e ON e.id = f.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN employees m ON m.id = e.manager_id
       WHERE ${where.join(" AND ")}
       ORDER BY f.flag_date DESC, f.created_at DESC`
    )
    .all(...params);

  const histStmt = db.prepare("SELECT * FROM flag_history WHERE flag_id = ? ORDER BY created_at ASC");
  const enriched = (flags as Array<Record<string, unknown>>).map((f) => ({
    ...f,
    history: histStmt.all(String(f.id)),
  }));

  return NextResponse.json({ flags: enriched });
}

export async function PATCH(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const flagId = String(body.flagId || "");
  const db = getDb();
  const flag = db
    .prepare(
      `SELECT f.*, e.manager_id FROM flags f
       JOIN employees e ON e.id = f.employee_id
       WHERE f.id = ?`
    )
    .get(flagId) as { id: string; employee_id: string; manager_id: string | null; status: string } | undefined;

  if (!flag) return NextResponse.json({ error: "Flag not found" }, { status: 404 });

  const isOwner = actor.id === flag.employee_id;
  const isManagerOrAdmin =
    actor.role === "hr_admin" ||
    actor.role === "sys_admin" ||
    (actor.role === "manager" && flag.manager_id === actor.id);

  if (!isOwner && !isManagerOrAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const nextStatus = body.status ? String(body.status) : flag.status;
  if (body.employee_response !== undefined) {
    db.prepare(
      `UPDATE flags SET employee_response = ?, status = CASE WHEN status IN ('open','notified') THEN 'acknowledged' ELSE status END,
       updated_at = datetime('now') WHERE id = ?`
    ).run(String(body.employee_response), flagId);
  }

  if (isManagerOrAdmin) {
    db.prepare(
      `UPDATE flags SET
         manager_follow_up = COALESCE(?, manager_follow_up),
         resolution_note = COALESCE(?, resolution_note),
         status = ?,
         resolved_by = CASE WHEN ? = 'resolved' THEN ? ELSE resolved_by END,
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      body.manager_follow_up ?? null,
      body.resolution_note ?? null,
      nextStatus,
      nextStatus,
      actor.id,
      flagId
    );
  }

  const updated = db.prepare("SELECT * FROM flags WHERE id = ?").get(flagId) as { status: string };
  db.prepare(
    `INSERT INTO flag_history (id, flag_id, actor_id, actor_name, action, from_status, to_status, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `fh_${crypto.randomUUID().slice(0, 8)}`,
    flagId,
    actor.id,
    actor.name,
    body.employee_response !== undefined ? "employee_responded" : `status_${updated.status}`,
    flag.status,
    updated.status,
    String(body.employee_response || body.resolution_note || body.manager_follow_up || "Updated flag")
  );

  recordAudit({
    entityType: "flag",
    entityId: flagId,
    actorId: actor.id,
    actorName: actor.name,
    action: "updated",
    changes: { from_status: flag.status, to_status: updated.status },
  });

  return NextResponse.json({ flag: updated });
}
