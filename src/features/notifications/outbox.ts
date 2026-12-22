import "server-only";

import { getServerEnvironment } from "@/config/server";
import { getTelegramNotificationSettings } from "./telegram-adapter";
import type { GuestRecord } from "@/features/reservations";
import type { CompanyQuotationRecord } from "@/features/company-quotations";
import type {
  ApprovedPayNowPayment,
  PayAtPropertyPayment,
  ReservationRecord,
} from "@/features/reservations";

/**
 * What a reservation's stay looked like before an edit: the interval and
 * one entry per room with the occupancy it held. Carried on the intent so
 * the administrative email can name the rooms that *left* the stay, which
 * the reservation's current state no longer knows about.
 */
export type ReservationStaySnapshot = Readonly<{
  checkIn: string;
  checkOut: string;
  rooms: readonly Readonly<{ guestCount: number; roomId: string }>[];
}>;

export type NotificationOutboxIntent = Readonly<{
  attempts: number;
  createdAt: Date;
  deliveredAt?: Date;
  id: string;
  lastErrorCode?: string;
  nextAttemptAt?: Date;
  paymentId?: string;
  quotationId?: string;
  recipient: string;
  reservationId?: string;
  status: "delivered" | "failed" | "pending" | "processing" | "retrying";
  /** Set only on `reservation_dates_changed_admin`: the stay as it was before the edit. */
  previousStay?: ReservationStaySnapshot;
  type:
    | "payment_collected_admin"
    | "reservation_confirmed_admin"
    | "reservation_confirmed_admin_telegram"
    | "reservation_confirmed_guest"
    | "reservation_dates_changed_admin"
    | "company_quotation_customer"
    | "company_quotation_admin"
    | "company_quotation_admin_telegram";
}>;

export type NotificationDeliveryRecord = Readonly<{
  at: Date;
  attempt: number;
  errorCode?: string;
  outboxId: string;
  status: "delivered" | "failed" | "retrying";
}>;

/** Async-compatible subset used by delivery workers in mock and PostgreSQL. */
export type NotificationDeliveryOutbox = Readonly<{
  completeDelivery: (
    id: string,
    now: Date
  ) => NotificationOutboxIntent | Promise<NotificationOutboxIntent>;
  failDelivery: (
    id: string,
    input: Readonly<{
      errorCode: string;
      now: Date;
      retryAt?: Date;
    }>
  ) => NotificationOutboxIntent | Promise<NotificationOutboxIntent>;
  listReady: (
    now: Date
  ) =>
    | readonly NotificationOutboxIntent[]
    | Promise<readonly NotificationOutboxIntent[]>;
  startDelivery: (
    id: string,
    now: Date
  ) =>
    | NotificationOutboxIntent
    | null
    | Promise<NotificationOutboxIntent | null>;
}>;

export type NotificationOutboxWriter<TContext> = Readonly<{
  writePaymentCollected: (
    context: TContext,
    input: Readonly<{
      payment: PayAtPropertyPayment;
      reservation: ReservationRecord;
    }>
  ) => Promise<void>;
  /**
   * Returns the outbox row of every intent it addressed - the guest's, the
   * invoice contact's when there is one, the administrative copy, and the
   * administrative Telegram alert when Telegram is configured - so
   * the caller can attempt delivery for exactly those rows right after the
   * reservation commits instead of waiting for the next outbox sweep.
   */
  writeReservationConfirmed: (
    context: TContext,
    input: Readonly<{
      guest: GuestRecord;
      payment: PayAtPropertyPayment | ApprovedPayNowPayment;
      reservation: ReservationRecord;
    }>
  ) => Promise<Readonly<{ outboxIds: readonly string[] }>>;
  writeCompanyQuotationRequested: (
    context: TContext,
    input: Readonly<{ quotation: CompanyQuotationRecord }>
  ) => Promise<Readonly<{ outboxIds: readonly string[] }>>;
  /**
   * Enqueues an idempotent operational alert once a reservation's stay is
   * modified - dates, rooms, or per-room occupancy. The idempotency key
   * includes the reservation's `updatedAt` so a retried edit of the exact
   * same mutation dedupes, while a later, distinct edit still notifies.
   *
   * `previousStay` is what the stay looked like before the edit. It is the
   * only way the email can name a room that left the stay, since the
   * updated reservation no longer carries it.
   */
  writeReservationDatesChanged: (
    context: TContext,
    input: Readonly<{
      previousStay: ReservationStaySnapshot;
      reservation: ReservationRecord;
    }>
  ) => Promise<void>;
}>;

export type NotificationOutboxRepository<TContext> =
  NotificationOutboxWriter<TContext> &
    NotificationDeliveryOutbox &
    Readonly<{
      completeDelivery: (id: string, now: Date) => NotificationOutboxIntent;
      failDelivery: (
        id: string,
        input: Readonly<{
          errorCode: string;
          now: Date;
          retryAt?: Date;
        }>
      ) => NotificationOutboxIntent;
      getById: (id: string) => NotificationOutboxIntent | null;
      list: () => readonly NotificationOutboxIntent[];
      listDeliveryRecords: () => readonly NotificationDeliveryRecord[];
      listReady: (now: Date) => readonly NotificationOutboxIntent[];
      startDelivery: (id: string, now: Date) => NotificationOutboxIntent | null;
    }>;

function createIntent(
  input: Omit<
    NotificationOutboxIntent,
    "attempts" | "createdAt" | "id" | "status"
  >
) {
  return Object.freeze({
    ...input,
    attempts: 0,
    createdAt: new Date(),
    id: crypto.randomUUID(),
    status: "pending" as const,
  });
}

export function createMockNotificationOutbox<TContext = unknown>(
  failWrite: (() => boolean) | undefined = undefined
): NotificationOutboxRepository<TContext> {
  const intents: NotificationOutboxIntent[] = [];
  const idempotencyKeys = new Set<string>();

  const keyToIntentId = new Map<string, string>();

  const addBatch = (
    candidates: readonly Readonly<{
      intent: NotificationOutboxIntent;
      key: string;
    }>[]
  ): readonly string[] => {
    const pending = candidates.filter(
      (candidate) => !idempotencyKeys.has(candidate.key)
    );
    if (pending.length > 0) {
      if (failWrite?.()) throw new Error("Notification outbox unavailable");
      for (const candidate of pending) {
        idempotencyKeys.add(candidate.key);
        keyToIntentId.set(candidate.key, candidate.intent.id);
        intents.push(candidate.intent);
      }
    }
    return candidates.map((candidate) => keyToIntentId.get(candidate.key)!);
  };

  const replace = (
    current: NotificationOutboxIntent,
    changes: Partial<NotificationOutboxIntent>
  ) => {
    const next = Object.freeze({ ...current, ...changes });
    intents.splice(intents.indexOf(current), 1, next);
    return next;
  };

  const deliveryRecords: NotificationDeliveryRecord[] = [];

  return Object.freeze({
    writeReservationConfirmed: async (_context, input) => {
      const adminRecipient = getServerEnvironment().ADMIN_NOTIFICATION_EMAIL;
      const telegramChatId = getTelegramNotificationSettings()?.chatId;
      const recipients = new Set([input.guest.email.trim().toLowerCase()]);
      if (input.reservation.invoiceRequest?.email)
        recipients.add(
          input.reservation.invoiceRequest.email.trim().toLowerCase()
        );
      const outboxIds = addBatch([
        ...[...recipients].map((recipient) => ({
          key: `reservation:${input.reservation.id}:guest:${recipient}`,
          intent: createIntent({
            recipient,
            reservationId: input.reservation.id,
            type: "reservation_confirmed_guest",
          }),
        })),
        {
          key: `reservation:${input.reservation.id}:admin`,
          intent: createIntent({
            recipient: adminRecipient,
            reservationId: input.reservation.id,
            type: "reservation_confirmed_admin",
          }),
        },
        ...(telegramChatId
          ? [
              {
                key: `reservation:${input.reservation.id}:admin:telegram`,
                intent: createIntent({
                  recipient: telegramChatId,
                  reservationId: input.reservation.id,
                  type: "reservation_confirmed_admin_telegram",
                }),
              },
            ]
          : []),
      ]);
      return { outboxIds };
    },
    writeReservationDatesChanged: async (_context, input) => {
      addBatch([
        {
          key: `reservation:${input.reservation.id}:dates_changed:${input.reservation.updatedAt.getTime()}`,
          intent: createIntent({
            previousStay: input.previousStay,
            recipient: getServerEnvironment().ADMIN_NOTIFICATION_EMAIL,
            reservationId: input.reservation.id,
            type: "reservation_dates_changed_admin",
          }),
        },
      ]);
    },
    writeCompanyQuotationRequested: async (_context, input) => {
      const quotation = input.quotation;
      const telegramChatId = getTelegramNotificationSettings()?.chatId;
      const outboxIds = addBatch([
        {
          key: `company-quotation:${quotation.id}:customer`,
          intent: createIntent({
            quotationId: quotation.id,
            recipient: quotation.email,
            type: "company_quotation_customer",
          }),
        },
        {
          key: `company-quotation:${quotation.id}:admin`,
          intent: createIntent({
            quotationId: quotation.id,
            recipient: getServerEnvironment().ADMIN_NOTIFICATION_EMAIL,
            type: "company_quotation_admin",
          }),
        },
        ...(telegramChatId
          ? [
              {
                key: `company-quotation:${quotation.id}:admin:telegram`,
                intent: createIntent({
                  quotationId: quotation.id,
                  recipient: telegramChatId,
                  type: "company_quotation_admin_telegram",
                }),
              },
            ]
          : []),
      ]);
      return { outboxIds };
    },
    writePaymentCollected: async (_context, input) => {
      addBatch([
        {
          key: `payment:${input.payment.id}:admin`,
          intent: createIntent({
            paymentId: input.payment.id,
            recipient: getServerEnvironment().ADMIN_NOTIFICATION_EMAIL,
            reservationId: input.reservation.id,
            type: "payment_collected_admin",
          }),
        },
      ]);
    },
    list: () => Object.freeze([...intents]),
    getById: (id) => intents.find((intent) => intent.id === id) ?? null,
    listReady: (now) =>
      Object.freeze(
        intents.filter(
          (intent) =>
            intent.status === "pending" ||
            (intent.status === "retrying" &&
              (intent.nextAttemptAt?.getTime() ?? 0) <= now.getTime())
        )
      ),
    startDelivery: (id) => {
      const current = intents.find((intent) => intent.id === id);
      if (!current || !["pending", "retrying"].includes(current.status))
        return null;
      return replace(current, {
        attempts: current.attempts + 1,
        lastErrorCode: undefined,
        nextAttemptAt: undefined,
        status: "processing",
      });
    },
    completeDelivery: (id, now) => {
      const current = intents.find((intent) => intent.id === id);
      if (!current || current.status !== "processing")
        throw new Error("Notification delivery unavailable");
      const delivered = replace(current, {
        deliveredAt: now,
        status: "delivered",
      });
      deliveryRecords.push(
        Object.freeze({
          at: now,
          attempt: delivered.attempts,
          outboxId: delivered.id,
          status: "delivered",
        })
      );
      return delivered;
    },
    failDelivery: (id, input) => {
      const current = intents.find((intent) => intent.id === id);
      if (!current || current.status !== "processing")
        throw new Error("Notification delivery unavailable");
      const status = input.retryAt ? "retrying" : "failed";
      const failed = replace(current, {
        lastErrorCode: input.errorCode,
        nextAttemptAt: input.retryAt,
        status,
      });
      deliveryRecords.push(
        Object.freeze({
          at: input.now,
          attempt: failed.attempts,
          errorCode: input.errorCode,
          outboxId: failed.id,
          status,
        })
      );
      return failed;
    },
    listDeliveryRecords: () => Object.freeze([...deliveryRecords]),
  });
}

const mockNotificationOutbox = createMockNotificationOutbox();

export function createNotificationOutboxWriter<TContext>(
  context: "mock" | "production"
): NotificationOutboxWriter<TContext> | null {
  if (context !== "mock") return null;
  return mockNotificationOutbox as NotificationOutboxWriter<TContext>;
}

export function getMockNotificationOutboxRepository() {
  if (getServerEnvironment().VISTA_VALLE_CONFIG_CONTEXT !== "mock") return null;
  return mockNotificationOutbox;
}

export function getNotificationOutboxWriter<
  TContext,
>(): NotificationOutboxWriter<TContext> | null {
  return createNotificationOutboxWriter(
    getServerEnvironment().VISTA_VALLE_CONFIG_CONTEXT
  );
}

export function getMockNotificationOutboxIntents() {
  if (getServerEnvironment().VISTA_VALLE_CONFIG_CONTEXT !== "mock") return [];
  return mockNotificationOutbox.list();
}
