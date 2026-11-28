import type { NotificationChannel } from "../types.ts";

export interface NotificationMessage {
  recipientId: string;
  recipientName: string;
  recipientEmail: string;
  notificationType: string;
  subject: string;
  message: string;
  relatedFlagId?: string | null;
  dedupKey: string;
  simulateFailure?: boolean;
}

export interface ChannelDeliveryResult {
  channel: NotificationChannel;
  status: "sent" | "failed";
  failureReason: string | null;
}

/**
 * Interface Segregation & Dependency Inversion:
 * Any notification provider (Teams, Outlook, Slack, etc.) implements this single contract.
 */
export interface INotificationChannel {
  readonly channelName: NotificationChannel;
  send(msg: NotificationMessage): ChannelDeliveryResult;
}

export interface INotificationRepository {
  hasSentByDedupKey(dedupKey: string): boolean;
  recordDelivery(
    msg: NotificationMessage,
    result: ChannelDeliveryResult,
    dedupKey: string
  ): void;
}
