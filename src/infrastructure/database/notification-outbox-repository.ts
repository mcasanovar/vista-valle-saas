import "server-only";

import {
  getTelegramNotificationSettings,
  type NotificationDeliveryOutbox,
  type NotificationOutboxIntent,
  type NotificationOutboxWriter,
  type ReservationStaySnapshot,
} from "@/features/notifications";
import { getServerEnvironment } from "@/config/server";
import { notificationOutbox } from "@/persistence/schema";
import { and, eq, inArray, lte, or, sql } from "drizzle-orm";

import type {
  ProductionDatabase,
  ProductionDatabaseTransaction,
} from "./client";

type NotificationInsert = Readonly<{
  idempotencyKey: string;
  payload: Record<string, unknown>;
  quotationId?: string;
  recipient: string;
  reservationId?: string;
  type: string;
}>;

/**
 * Writes notification intents through the transaction that created the
 * reservation. Payloads intentionally contain only operational identifiers;
 * delivery workers fetch their presentation data from trusted persistence.
 */
/**
 * Returns the id of each row addressed by `intents`, in the same order,
 * whether it was just inserted or already existed under that idempotency
 * key - so a caller can always learn the real outbox row to process next,
 * even when this write is a retried duplicate of an earlier one.
 */
async function writeIntents(
  tx: ProductionDatabaseTransaction,
  intents: readonly NotificationInsert[]
): Promise<readonly string[]> {
  if (intents.length === 0) return [];
  const keys = intents.map((intent) => intent.idempotencyKey);
  await tx
    .insert(notificationOutbox)
    .values([...intents])
    .onConflictDoNothing({ target: notificationOutbox.idempotencyKey });
  const rows = await tx
    .select({
      id: notificationOutbox.id,
      idempotencyKey: notificationOutbox.idempotencyKey,
    })
    .from(notificationOutbox)
    .where(inArray(notificationOutbox.idempotencyKey, keys));
  const idByKey = new Map(rows.map((row) => [row.idempotencyKey, row.id]));
  return keys.map((key) => idByKey.get(key)!);
}

/** Persistent outbox adapter. It must only be used inside a DB transaction. */
export function createDrizzleNotificationOutboxWriter(
  adminRecipient = getServerEnvironment().ADMIN_NOTIFICATION_EMAIL,
  /** Absent when Telegram is not configured: no Telegram intent is written. */
  telegramChatId = getTelegramNotificationSettings()?.chatId
): NotificationOutboxWriter<ProductionDatabaseTransaction> {
  return Object.freeze({
    writeReservationConfirmed: async (tx, input) => {
      const recipients = new Set([input.guest.email.trim().toLowerCase()]);
      const invoiceEmail = input.reservation.invoiceRequest?.email
        .trim()
        .toLowerCase();
      if (invoiceEmail) recipients.add(invoiceEmail);
      const reservationId = input.reservation.id;

      const outboxIds = await writeIntents(tx, [
        ...[...recipients].map((recipient) => ({
          idempotencyKey: `reservation:${reservationId}:guest:${recipient}`,
          payload: { reservationId },
          recipient,
          reservationId,
          type: "reservation_confirmed_guest",
        })),
        {
          idempotencyKey: `reservation:${reservationId}:admin`,
          payload: { reservationId },
          recipient: adminRecipient,
          reservationId,
          type: "reservation_confirmed_admin",
        },
        // Same transaction and idempotency rules as the email intents, so a
        // Telegram alert exists exactly when the reservation does.
        ...(telegramChatId
          ? [
              {
                idempotencyKey: `reservation:${reservationId}:admin:telegram`,
                payload: { reservationId },
                recipient: telegramChatId,
                reservationId,
                type: "reservation_confirmed_admin_telegram",
              },
            ]
          : []),
      ]);
      return { outboxIds };
    },
    writeReservationDatesChanged: async (tx, input) => {
      const reservationId = input.reservation.id;
      await writeIntents(tx, [
        {
          idempotencyKey: `reservation:${reservationId}:dates_changed:${input.reservation.updatedAt.getTime()}`,
          // The previous stay rides along in the existing jsonb payload -
          // no schema change - because the email must name the rooms that
          // left, which the updated reservation no longer carries.
          payload: { previousStay: input.previousStay, reservationId },
          recipient: adminRecipient,
          reservationId,
          type: "reservation_dates_changed_admin",
        },
      ]);
    },
    writePaymentCollected: async (tx, input) => {
      await writeIntents(tx, [
        {
          idempotencyKey: `payment:${input.payment.id}:admin`,
          payload: {
            paymentId: input.payment.id,
            reservationId: input.reservation.id,
          },
          recipient: adminRecipient,
          reservationId: input.reservation.id,
          type: "payment_collected_admin",
        },
      ]);
    },
    writeCompanyQuotationRequested: async (tx, input) => {
      const quotation = input.quotation;
      const outboxIds = await writeIntents(tx, [
        {
          idempotencyKey: `company-quotation:${quotation.id}:customer`,
          payload: { quotationId: quotation.id },
          quotationId: quotation.id,
          recipient: quotation.email,
          type: "company_quotation_customer",
        },
        {
          idempotencyKey: `company-quotation:${quotation.id}:admin`,
          payload: { quotationId: quotation.id },
          quotationId: quotation.id,
          recipient: adminRecipient,
          type: "company_quotation_admin",
        },
        ...(telegramChatId
          ? [
              {
                idempotencyKey: `company-quotation:${quotation.id}:admin:telegram`,
                payload: { quotationId: quotation.id },
                quotationId: quotation.id,
                recipient: telegramChatId,
                type: "company_quotation_admin_telegram",
              },
            ]
          : []),
      ]);
      return { outboxIds };
    },
  });
}

type OutboxRow = typeof notificationOutbox.$inferSelect;

function toIntent(row: OutboxRow): NotificationOutboxIntent {
  const type = row.type as NotificationOutboxIntent["type"];
  return Object.freeze({
    attempts: row.attempts,
    createdAt: row.createdAt,
    deliveredAt: row.deliveredAt ?? undefined,
    id: row.id,
    lastErrorCode: row.lastError ?? undefined,
    nextAttemptAt: row.nextAttemptAt ?? undefined,
    paymentId:
      typeof row.payload === "object" && row.payload
        ? ((row.payload as Record<string, unknown>).paymentId as
            | string
            | undefined)
        : undefined,
    previousStay:
      typeof row.payload === "object" && row.payload
        ? ((row.payload as Record<string, unknown>).previousStay as
            | ReservationStaySnapshot
            | undefined)
        : undefined,
    quotationId: row.quotationId ?? undefined,
    recipient: row.recipient,
    reservationId: row.reservationId ?? undefined,
    status: row.status,
    type,
  });
}

/**
 * PostgreSQL claim/update adapter. Claiming uses one conditional UPDATE, so
 * concurrent schedulers can list the same row but only one reaches delivery.
 */
export function createDrizzleNotificationDeliveryOutbox(
  db: ProductionDatabase,
  types?: readonly NotificationOutboxIntent["type"][]
): NotificationDeliveryOutbox {
  const typeFilter =
    types && types.length > 0
      ? inArray(notificationOutbox.type, [...types])
      : undefined;
  const readyCondition = (now: Date) =>
    and(
      or(
        eq(notificationOutbox.status, "pending"),
        and(
          eq(notificationOutbox.status, "retrying"),
          lte(notificationOutbox.nextAttemptAt, now)
        )
      ),
      typeFilter
    );
  return Object.freeze({
    listReady: async (now) =>
      Object.freeze(
        (
          await db
            .select()
            .from(notificationOutbox)
            .where(readyCondition(now))
            .orderBy(notificationOutbox.createdAt)
        ).map(toIntent)
      ),
    startDelivery: async (id, now) => {
      const [claimed] = await db
        .update(notificationOutbox)
        .set({
          attempts: sql`${notificationOutbox.attempts} + 1`,
          lastError: null,
          nextAttemptAt: null,
          status: "processing",
          updatedAt: now,
        })
        .where(and(eq(notificationOutbox.id, id), readyCondition(now)))
        .returning();
      return claimed ? toIntent(claimed) : null;
    },
    completeDelivery: async (id, now) => {
      const [delivered] = await db
        .update(notificationOutbox)
        .set({ deliveredAt: now, status: "delivered", updatedAt: now })
        .where(
          and(
            eq(notificationOutbox.id, id),
            eq(notificationOutbox.status, "processing")
          )
        )
        .returning();
      if (!delivered) throw new Error("Notification delivery unavailable");
      return toIntent(delivered);
    },
    failDelivery: async (id, input) => {
      const status = input.retryAt ? "retrying" : "failed";
      const [failed] = await db
        .update(notificationOutbox)
        .set({
          lastError: input.errorCode,
          nextAttemptAt: input.retryAt ?? null,
          status,
          updatedAt: input.now,
        })
        .where(
          and(
            eq(notificationOutbox.id, id),
            eq(notificationOutbox.status, "processing")
          )
        )
        .returning();
      if (!failed) throw new Error("Notification delivery unavailable");
      return toIntent(failed);
    },
  });
}
