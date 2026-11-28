import test from "node:test";
import assert from "node:assert/strict";
import { NotificationDispatcher } from "../notifications/dispatcher.ts";
import type {
  ChannelDeliveryResult,
  INotificationChannel,
  INotificationRepository,
  NotificationMessage,
} from "../notifications/channel.interface.ts";

class StubChannel implements INotificationChannel {
  readonly channelName;
  private readonly shouldFail: boolean;

  constructor(channelName: "teams_dm" | "outlook_email", shouldFail = false) {
    this.channelName = channelName;
    this.shouldFail = shouldFail;
  }

  send(): ChannelDeliveryResult {
    return this.shouldFail
      ? { channel: this.channelName, status: "failed", failureReason: "Simulated outage" }
      : { channel: this.channelName, status: "sent", failureReason: null };
  }
}

class InMemoryNotifRepo implements INotificationRepository {
  public records: Array<{ dedupKey: string; channel: string; status: string }> = [];

  hasSentByDedupKey(dedupKey: string): boolean {
    return this.records.some((r) => r.dedupKey === dedupKey && r.status === "sent");
  }

  recordDelivery(
    _msg: NotificationMessage,
    result: ChannelDeliveryResult,
    dedupKey: string
  ): void {
    this.records.push({ dedupKey, channel: result.channel, status: result.status });
  }
}

const sampleMsg: NotificationMessage = {
  recipientId: "emp_1",
  recipientName: "Ananya",
  recipientEmail: "ananya@workpulse.io",
  notificationType: "missing_report",
  subject: "Missing Log",
  message: "Please submit your log.",
  dedupKey: "missing:emp_1:2026-11-26",
};

test("dispatches via primary channel and deduplicates repeat sends", () => {
  const repo = new InMemoryNotifRepo();
  const dispatcher = new NotificationDispatcher(
    new StubChannel("teams_dm", false),
    new StubChannel("outlook_email", false),
    repo
  );

  const first = dispatcher.dispatch(sampleMsg);
  assert.equal(first.sent, true);
  assert.equal(first.channelUsed, "teams_dm");
  assert.equal(first.usedFallback, false);

  const second = dispatcher.dispatch(sampleMsg);
  assert.equal(second.sent, false);
  assert.equal(second.deduplicated, true);
  assert.equal(second.status, "suppressed");
});

test("falls back to Outlook when primary Teams channel fails", () => {
  const repo = new InMemoryNotifRepo();
  const dispatcher = new NotificationDispatcher(
    new StubChannel("teams_dm", true),
    new StubChannel("outlook_email", false),
    repo
  );

  const res = dispatcher.dispatch(sampleMsg);
  assert.equal(res.sent, true);
  assert.equal(res.usedFallback, true);
  assert.equal(res.channelUsed, "outlook_email");
  assert.equal(repo.records.length, 2);
});
