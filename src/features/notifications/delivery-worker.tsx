import "server-only";

import type { ReservationOrigin } from "@/features/reservations";

import {
  renderNewReservationAdminAlertEmail,
  renderPayAtPropertyConfirmationEmail,
  renderPaymentCollectedAdminEmail,
  renderReservationDatesChangedAdminEmail,
  type ReservationStayChangeEmailData,
  renderCompanyQuotationAdminEmail,
  renderCompanyQuotationCustomerEmail,
} from "./email-template-renderer";
import type { PayAtPropertyConfirmationEmailData } from "./email-templates";
import type {
  NotificationDeliveryOutbox,
  NotificationOutboxIntent,
} from "./outbox";
import { EmailDeliveryError, type ResendEmailAdapter } from "./resend-adapter";
import {
  TelegramDeliveryError,
  type TelegramNotificationAdapter,
} from "./telegram-adapter";
import {
  type NewReservationTelegramData,
  renderCompanyQuotationTelegramMessage,
  renderNewReservationTelegramMessage,
} from "./telegram-message-renderer";
import { getServerEnvironment } from "@/config/server";
import type { CompanyQuotationEmailData } from "./email-templates";

export type NotificationTemplateDataSource = Readonly<{
  getReservationEmailData: (
    reservationId: string
  ) => Promise<
    | (PayAtPropertyConfirmationEmailData &
        Readonly<{ origin: ReservationOrigin }>)
    | null
  >;
  getCompanyQuotationEmailData?: (
    quotationId: string
  ) => Promise<CompanyQuotationEmailData | null>;
  /**
   * Resolves display names for rooms by id, including rooms a reservation
   * no longer references - needed to name the rooms a stay edit removed.
   * Optional: without it, a removed room is reported by its identifier.
   */
  getRoomNamesByIds?: (
    roomIds: readonly string[]
  ) => Promise<ReadonlyMap<string, string>>;
  /**
   * Data for the administrative Telegram alert. Optional so sources that
   * only serve email keep type-checking; without it a Telegram intent
   * fails permanently instead of being sent with incomplete data.
   */
  getReservationTelegramData?: (
    reservationId: string
  ) => Promise<NewReservationTelegramData | null>;
}>;

/**
 * Diffs the stay snapshot carried on the intent against the reservation's
 * current rooms, so the email can say which rooms came in and which went
 * out. Returns `undefined` when the intent carries no snapshot (an intent
 * enqueued before this field existed), in which case the email renders
 * without a "what changed" section rather than failing.
 */
async function buildStayChange(
  intent: NotificationOutboxIntent,
  data: PayAtPropertyConfirmationEmailData,
  source: NotificationTemplateDataSource
): Promise<ReservationStayChangeEmailData | undefined> {
  const previousStay = intent.previousStay;
  if (!previousStay) return undefined;

  const currentItems = data.items ?? [];
  const currentRoomIds = new Set(
    currentItems
      .map((item) => item.roomId)
      .filter((roomId): roomId is string => Boolean(roomId))
  );
  const previousRoomIds = new Set(
    previousStay.rooms.map((room) => room.roomId)
  );

  const removedRoomIds = previousStay.rooms
    .map((room) => room.roomId)
    .filter((roomId) => !currentRoomIds.has(roomId));
  // Removed rooms are no longer on the reservation, so their names cannot
  // come from the reservation's own projection.
  const removedNames = removedRoomIds.length > 0
    ? ((await source.getRoomNamesByIds?.(removedRoomIds)) ?? new Map())
    : new Map<string, string>();

  return Object.freeze({
    addedRooms: currentItems
      .filter((item) => item.roomId && !previousRoomIds.has(item.roomId))
      .map((item) =>
        Object.freeze({
          guestCount: item.guestCount ?? 1,
          roomName: item.roomName,
        })
      ),
    datesChanged:
      previousStay.checkIn !== data.checkIn ||
      previousStay.checkOut !== data.checkOut,
    previousCheckIn: previousStay.checkIn,
    previousCheckOut: previousStay.checkOut,
    removedRooms: removedRoomIds.map((roomId) =>
      Object.freeze({ roomName: removedNames.get(roomId) ?? roomId })
    ),
  });
}

export type NotificationDeliveryWorker = Readonly<{
  process: (outboxId: string) => Promise<void>;
  processReady: () => Promise<void>;
}>;

function retryAt(now: Date, attempt: number) {
  return new Date(now.getTime() + 60_000 * 2 ** (attempt - 1));
}

async function renderEmail(
  intent: NotificationOutboxIntent,
  source: NotificationTemplateDataSource
): Promise<Pick<import("./resend-adapter").DeliveryEmail, "html" | "subject">> {
  if (
    intent.type === "company_quotation_customer" ||
    intent.type === "company_quotation_admin"
  ) {
    const quotationId = intent.quotationId;
    if (!quotationId || !source.getCompanyQuotationEmailData) {
      throw new EmailDeliveryError("permanent", "delivery_permanent");
    }
    const data = await source.getCompanyQuotationEmailData(quotationId);
    if (!data) throw new EmailDeliveryError("permanent", "delivery_permanent");
    return {
      html:
        intent.type === "company_quotation_customer"
          ? renderCompanyQuotationCustomerEmail(data)
          : renderCompanyQuotationAdminEmail(data),
      subject:
        intent.type === "company_quotation_customer"
          ? "Tu cotización de Vista Valle"
          : "Nueva cotización empresarial",
    };
  }

  if (intent.type === "payment_collected_admin") {
    if (!intent.reservationId) {
      throw new EmailDeliveryError("permanent", "delivery_permanent");
    }
    return {
      html: renderPaymentCollectedAdminEmail(intent.reservationId),
      subject: "Cobro presencial registrado",
    };
  }

  if (!intent.reservationId) {
    throw new EmailDeliveryError("permanent", "delivery_permanent");
  }
  const data = await source.getReservationEmailData(intent.reservationId);
  if (!data) throw new EmailDeliveryError("permanent", "delivery_permanent");
  if (intent.type === "reservation_confirmed_guest") {
    return {
      html: renderPayAtPropertyConfirmationEmail(data),
      subject: "Tu reserva en Vista Valle está confirmada",
    };
  }
  if (intent.type === "reservation_dates_changed_admin") {
    return {
      html: renderReservationDatesChangedAdminEmail(
        data,
        await buildStayChange(intent, data, source)
      ),
      subject: "Estadía de reserva actualizada",
    };
  }
  return {
    html: renderNewReservationAdminAlertEmail(data),
    subject: "Nueva reserva confirmada",
  };
}

/**
 * Telegram intents carry the chat id as their recipient. The message is
 * rendered from trusted persistence, never from the intent's payload.
 */
async function renderTelegramText(
  intent: NotificationOutboxIntent,
  source: NotificationTemplateDataSource
): Promise<string> {
  if (intent.type === "company_quotation_admin_telegram") {
    if (!intent.quotationId || !source.getCompanyQuotationEmailData) {
      throw new TelegramDeliveryError("permanent", "delivery_permanent");
    }
    const data = await source.getCompanyQuotationEmailData(intent.quotationId);
    if (!data) {
      throw new TelegramDeliveryError("permanent", "delivery_permanent");
    }
    return renderCompanyQuotationTelegramMessage(data);
  }

  if (!intent.reservationId || !source.getReservationTelegramData) {
    throw new TelegramDeliveryError("permanent", "delivery_permanent");
  }
  const data = await source.getReservationTelegramData(intent.reservationId);
  if (!data) throw new TelegramDeliveryError("permanent", "delivery_permanent");
  return renderNewReservationTelegramMessage(data);
}

async function deliverTelegram(
  intent: NotificationOutboxIntent,
  source: NotificationTemplateDataSource,
  adapter: TelegramNotificationAdapter | null
) {
  if (!adapter) {
    throw new TelegramDeliveryError("permanent", "delivery_permanent");
  }
  await adapter.deliver({
    chatId: intent.recipient,
    idempotencyKey: intent.id,
    text: await renderTelegramText(intent, source),
  });
}

/** Intent types that travel through Telegram instead of email. */
const telegramIntentTypes: ReadonlySet<NotificationOutboxIntent["type"]> =
  new Set([
    "company_quotation_admin_telegram",
    "reservation_confirmed_admin_telegram",
  ]);

/**
 * Processes persisted intents only; it has no scheduler or UI responsibility.
 * Every channel shares one claim, retry and trace policy: the intent's type
 * only decides which adapter carries it. `telegramAdapter` is optional so a
 * composition without Telegram still delivers email exactly as before.
 */
export function createNotificationDeliveryWorker(
  outbox: NotificationDeliveryOutbox,
  adapter: ResendEmailAdapter,
  source: NotificationTemplateDataSource,
  now: () => Date = () => new Date(),
  maxAttempts = 3,
  telegramAdapter: TelegramNotificationAdapter | null = null
): NotificationDeliveryWorker {
  const process = async (outboxId: string) => {
    const started = await outbox.startDelivery(outboxId, now());
    if (!started) return;

    try {
      if (telegramIntentTypes.has(started.type)) {
        await deliverTelegram(started, source, telegramAdapter);
      } else {
        const rendered = await renderEmail(started, source);
        await adapter.deliver({
          ...rendered,
          from: getServerEnvironment().RESEND_FROM_EMAIL,
          idempotencyKey: started.id,
          recipient: started.recipient,
          replyTo: getServerEnvironment().ADMIN_NOTIFICATION_EMAIL,
        });
      }
      await outbox.completeDelivery(started.id, now());
    } catch (error) {
      const deliveryError =
        error instanceof EmailDeliveryError ||
        error instanceof TelegramDeliveryError
          ? error
          : new EmailDeliveryError("transient", "delivery_transient");
      await outbox.failDelivery(started.id, {
        errorCode: deliveryError.safeCode,
        now: now(),
        retryAt:
          deliveryError.kind === "transient" && started.attempts < maxAttempts
            ? retryAt(now(), started.attempts)
            : undefined,
      });
    }
  };

  return Object.freeze({
    process,
    processReady: async () => {
      const ready = await outbox.listReady(now());
      for (const intent of ready) await process(intent.id);
    },
  });
}
