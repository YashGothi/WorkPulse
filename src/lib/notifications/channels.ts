import crypto from "node:crypto";
import { getDb } from "../db.ts";
import type {
  ChannelDeliveryResult,
  INotificationChannel,
  INotificationRepository,
  NotificationMessage,
} from "./channel.interface.ts";

/**
 * Microsoft Teams DM channel implementation.
 */
export class TeamsNotificationChannel implements INotificationChannel {
  readonly channelName = "teams_dm" as const;

  send(msg: NotificationMessage): ChannelDeliveryResult {
    if (msg.simulateFailure) {
      return {
        channel: this.channelName,
        status: "failed",
        failureReason: "Microsoft Graph 503: Temporary Teams channel delivery failure",
      };
    }
    return {
      channel: this.channelName,
      status: "sent",
      failureReason: null,
    };
  }
}

/**
 * Microsoft Outlook Email channel implementation.
 */
export class OutlookNotificationChannel implements INotificationChannel {
  readonly channelName = "outlook_email" as const;

  send(msg: NotificationMessage): ChannelDeliveryResult {
    if (msg.simulateFailure) {
      return {
        channel: this.channelName,
        status: "failed",
        failureReason: "SMTP/Graph Mail error: Delivery failed",
      };
    }
    return {
      channel: this.channelName,
      status: "sent",
      failureReason: null,
    };
  }
}

export class SqliteNotificationRepository implements INotificationRepository {
  hasSentByDedupKey(dedupKey: string): boolean {
    const db = getDb();
    const row = db
      .prepare("SELECT id FROM notifications WHERE dedup_key = ? AND delivery_status = 'sent'")
      .get(dedupKey) as { id: string } | undefined;
    return Boolean(row);
  }

  recordDelivery(
    msg: NotificationMessage,
    result: ChannelDeliveryResult,
    dedupKey: string
  ): void {
    const db = getDb();
    db.prepare(
      `INSERT INTO notifications (
        id, recipient_id, recipient_name, recipient_email, notification_type, channel,
        subject, message, delivery_status, failure_reason, related_flag_id, dedup_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `ntf_${crypto.randomUUID().slice(0, 8)}`,
      msg.recipientId,
      msg.recipientName,
      msg.recipientEmail,
      msg.notificationType,
      result.channel,
      msg.subject,
      msg.message,
      result.status,
      result.failureReason,
      msg.relatedFlagId ?? null,
      dedupKey
    );
  }
}
