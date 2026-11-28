import type {
  INotificationChannel,
  INotificationRepository,
  NotificationMessage,
} from "./channel.interface.ts";

export interface DispatchOutcome {
  sent: boolean;
  deduplicated: boolean;
  channelUsed: string;
  usedFallback: boolean;
  status: "sent" | "failed" | "suppressed";
}

/**
 * Open/Closed & Dependency Inversion:
 * Orchestrates notification delivery through injected INotificationChannel
 * primary/backup channels and INotificationRepository persistence.
 */
export class NotificationDispatcher {
  private readonly primary: INotificationChannel;
  private readonly backup: INotificationChannel | null;
  private readonly repo: INotificationRepository;

  constructor(
    primary: INotificationChannel,
    backup: INotificationChannel | null,
    repo: INotificationRepository
  ) {
    this.primary = primary;
    this.backup = backup;
    this.repo = repo;
  }

  dispatch(msg: NotificationMessage): DispatchOutcome {
    const primaryKey = msg.dedupKey;
    if (this.repo.hasSentByDedupKey(primaryKey)) {
      return {
        sent: false,
        deduplicated: true,
        channelUsed: this.primary.channelName,
        usedFallback: false,
        status: "suppressed",
      };
    }

    const primaryResult = this.primary.send(msg);
    this.repo.recordDelivery(msg, primaryResult, primaryKey);

    if (primaryResult.status === "sent") {
      return {
        sent: true,
        deduplicated: false,
        channelUsed: this.primary.channelName,
        usedFallback: false,
        status: "sent",
      };
    }

    // Automatic fallback to backup channel (e.g., Outlook) when primary fails
    if (this.backup) {
      const backupMsg: NotificationMessage = {
        ...msg,
        simulateFailure: false,
        notificationType: `${msg.notificationType}_backup`,
      };
      const backupKey = `${primaryKey}:backup`;
      const backupResult = this.backup.send(backupMsg);
      this.repo.recordDelivery(backupMsg, backupResult, backupKey);

      return {
        sent: backupResult.status === "sent",
        deduplicated: false,
        channelUsed: this.backup.channelName,
        usedFallback: true,
        status: backupResult.status,
      };
    }

    return {
      sent: false,
      deduplicated: false,
      channelUsed: this.primary.channelName,
      usedFallback: false,
      status: "failed",
    };
  }
}
