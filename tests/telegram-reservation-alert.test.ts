import { afterEach, describe, expect, it, vi } from "vitest";

import {
  classifyTelegramHttpFailure,
  createMockNotificationOutbox,
  createMockResendEmailAdapter,
  createMockTelegramNotificationAdapter,
  createNotificationDeliveryWorker,
  createTelegramBotApiTransport,
  createTelegramNotificationAdapter,
  getTelegramNotificationAdapter,
  getTelegramNotificationSettings,
  notificationEmailTemplateFixture,
  renderNewReservationTelegramMessage,
  TelegramDeliveryError,
  type NewReservationTelegramData,
  type NotificationTemplateDataSource,
} from "@/features/notifications";
import type {
  GuestRecord,
  PayAtPropertyPayment,
  ReservationRecord,
} from "@/features/reservations";

const reservation: ReservationRecord = Object.freeze({
  chargesClp: 0,
  checkIn: "2052-01-01",
  checkOut: "2052-01-03",
  createdAt: new Date("2051-12-20T18:05:00.000Z"),
  guestCount: 3,
  guestId: "guest-telegram",
  id: "reservation-telegram",
  invoiceRequest: undefined,
  items: Object.freeze([
    Object.freeze({
      chargesClp: 0,
      guestCount: 2,
      nightlyPriceClp: 60000,
      nightlyPriceManual: false,
      nights: 2,
      roomId: "demo-room-valle",
      subtotalClp: 120000,
    }),
    Object.freeze({
      chargesClp: 0,
      guestCount: 1,
      nightlyPriceClp: 45000,
      nightlyPriceManual: false,
      nights: 2,
      roomId: "demo-room-cerro",
      subtotalClp: 90000,
    }),
  ]),
  nightlyPriceClp: 60000,
  origin: "website",
  paymentMode: "pay_at_property",
  publicId: "VV-TELEGRAM-DEMO",
  roomId: "demo-room-valle",
  status: "confirmed",
  totalClp: 210000,
  updatedAt: new Date("2051-12-20T18:05:00.000Z"),
});

const payment: PayAtPropertyPayment = Object.freeze({
  amountClp: 210000,
  currency: "CLP",
  externalReference: "private-reference",
  id: "payment-telegram",
  mode: "pay_at_property",
  provider: "pay_at_property",
  reservationId: reservation.id,
  status: "pending",
});

const guest: GuestRecord = Object.freeze({
  email: "guest-telegram@example.test",
  firstName: "Ana",
  id: "guest-telegram",
  lastName: "Pérez",
  phone: "+56 9 1234 5678",
});

const telegramData: NewReservationTelegramData = Object.freeze({
  checkIn: reservation.checkIn,
  checkOut: reservation.checkOut,
  createdAt: reservation.createdAt,
  guestEmail: guest.email,
  guestName: "Ana Pérez",
  items: Object.freeze([
    Object.freeze({
      chargesClp: 0,
      guestCount: 2,
      nightlyPriceClp: 60000,
      nights: 2,
      roomName: "Cabaña Valle",
      subtotalClp: 120000,
    }),
    Object.freeze({
      chargesClp: 0,
      guestCount: 1,
      nightlyPriceClp: 45000,
      nights: 2,
      roomName: "Habitación Cerro",
      subtotalClp: 90000,
    }),
  ]),
  nights: 2,
  origin: "website",
  publicId: reservation.publicId,
  totalClp: reservation.totalClp,
});

const source: NotificationTemplateDataSource = Object.freeze({
  getReservationEmailData: async () => ({
    ...notificationEmailTemplateFixture,
    origin: reservation.origin,
  }),
  getReservationTelegramData: async () => telegramData,
});

function enableTelegram() {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:mock-telegram-bot-token");
  vi.stubEnv("TELEGRAM_CHAT_ID", "-1001234567890");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Telegram settings", () => {
  it("is off unless both the token and the chat id are configured", () => {
    expect(
      getTelegramNotificationSettings({
        TELEGRAM_BOT_TOKEN: undefined,
        TELEGRAM_CHAT_ID: undefined,
      })
    ).toBeNull();
    expect(
      getTelegramNotificationSettings({
        TELEGRAM_BOT_TOKEN: "123456:token",
        TELEGRAM_CHAT_ID: undefined,
      })
    ).toBeNull();
    expect(
      getTelegramNotificationSettings({
        TELEGRAM_BOT_TOKEN: undefined,
        TELEGRAM_CHAT_ID: "-100123",
      })
    ).toBeNull();
    expect(
      getTelegramNotificationSettings({
        TELEGRAM_BOT_TOKEN: "123456:token",
        TELEGRAM_CHAT_ID: "-100123",
      })
    ).toEqual({ botToken: "123456:token", chatId: "-100123" });
  });

  it("reads blank environment values as absent", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "  ");
    vi.stubEnv("TELEGRAM_CHAT_ID", "");

    expect(getTelegramNotificationSettings()).toBeNull();
  });
});

describe("Telegram outbox intent", () => {
  it("is not enqueued when Telegram is not configured", async () => {
    const outbox = createMockNotificationOutbox();

    const { outboxIds } = await outbox.writeReservationConfirmed(undefined, {
      guest,
      payment,
      reservation,
    });

    expect(outboxIds).toHaveLength(2);
    expect(
      outbox
        .list()
        .some(
          (intent) => intent.type === "reservation_confirmed_admin_telegram"
        )
    ).toBe(false);
  });

  it("is enqueued once, next to the email intents, addressed to the chat id", async () => {
    enableTelegram();
    const outbox = createMockNotificationOutbox();

    const first = await outbox.writeReservationConfirmed(undefined, {
      guest,
      payment,
      reservation,
    });
    const retried = await outbox.writeReservationConfirmed(undefined, {
      guest,
      payment,
      reservation,
    });

    const telegram = outbox
      .list()
      .filter(
        (intent) => intent.type === "reservation_confirmed_admin_telegram"
      );
    expect(telegram).toHaveLength(1);
    expect(telegram[0]).toMatchObject({
      recipient: "-1001234567890",
      reservationId: reservation.id,
      status: "pending",
    });
    expect(first.outboxIds).toHaveLength(3);
    expect(first.outboxIds).toContain(telegram[0]?.id);
    expect(retried.outboxIds).toEqual(first.outboxIds);
  });
});

describe("Telegram message", () => {
  it("reports creation time, stay, guest, every room's arithmetic and the total", () => {
    const text = renderNewReservationTelegramMessage(telegramData);

    expect(text).toContain("Nueva reserva confirmada (sitio web)");
    expect(text).toContain("Código: VV-TELEGRAM-DEMO");
    // 18:05 UTC is 15:05 in America/Santiago during its summer time.
    expect(text).toMatch(/Reservada el: 20 de diciembre de 2051.*15:05/);
    expect(text).toContain("Entrada: 1 de enero de 2052");
    expect(text).toContain("Salida: 3 de enero de 2052 (2 noches)");
    expect(text).toContain("Huésped: Ana Pérez");
    expect(text).toContain("Correo: guest-telegram@example.test");
    expect(text).toContain(
      "- Cabaña Valle, 2 personas: CLP 60.000 x 2 noches = CLP 120.000"
    );
    expect(text).toContain(
      "- Habitación Cerro, 1 persona: CLP 45.000 x 2 noches = CLP 90.000"
    );
    expect(text).toContain("Total: CLP 210.000");
    expect(text).toContain("bloquear las fechas en Airbnb y Booking");
  });

  it("names an extra charge so the room line still adds up", () => {
    const text = renderNewReservationTelegramMessage({
      ...telegramData,
      items: [
        {
          chargesClp: 10000,
          guestCount: 2,
          nightlyPriceClp: 60000,
          nights: 2,
          roomName: "Cabaña Valle",
          subtotalClp: 130000,
        },
      ],
      totalClp: 130000,
    });

    expect(text).toContain(
      "CLP 60.000 x 2 noches + cargos CLP 10.000 = CLP 130.000"
    );
  });

  it("leaves out the guest lines when the guest can no longer be read", () => {
    const text = renderNewReservationTelegramMessage({
      ...telegramData,
      guestEmail: undefined,
      guestName: undefined,
    });

    expect(text).not.toContain("Huésped:");
    expect(text).not.toContain("Correo:");
    expect(text).not.toContain("undefined");
  });

  it("never carries the guest's phone or payment references", () => {
    const text = renderNewReservationTelegramMessage(telegramData);

    expect(text).not.toContain(guest.phone);
    expect(text).not.toContain("private-reference");
  });
});

describe("Telegram delivery", () => {
  it("delivers the alert alongside the emails, each through its own adapter", async () => {
    enableTelegram();
    const outbox = createMockNotificationOutbox();
    await outbox.writeReservationConfirmed(undefined, {
      guest,
      payment,
      reservation,
    });
    const email = createMockResendEmailAdapter();
    const telegram = createMockTelegramNotificationAdapter();
    const worker = createNotificationDeliveryWorker(
      outbox,
      email,
      source,
      undefined,
      undefined,
      telegram
    );

    await worker.processReady();
    await worker.processReady();

    expect(email.listDelivered()).toHaveLength(2);
    expect(telegram.listDelivered()).toHaveLength(1);
    expect(telegram.listDelivered()[0]).toMatchObject({
      chatId: "-1001234567890",
    });
    expect(telegram.listDelivered()[0]?.text).toContain("VV-TELEGRAM-DEMO");
    expect(outbox.list().every((intent) => intent.status === "delivered")).toBe(
      true
    );
  });

  it("retries a transient Telegram failure without touching the emails", async () => {
    enableTelegram();
    const outbox = createMockNotificationOutbox();
    await outbox.writeReservationConfirmed(undefined, {
      guest,
      payment,
      reservation,
    });
    const email = createMockResendEmailAdapter();
    const telegram = createMockTelegramNotificationAdapter(async () => {
      throw classifyTelegramHttpFailure(429);
    });
    const now = new Date("2052-01-01T00:00:00.000Z");
    const worker = createNotificationDeliveryWorker(
      outbox,
      email,
      source,
      () => now,
      undefined,
      telegram
    );

    await worker.processReady();

    const alert = outbox
      .list()
      .find((intent) => intent.type === "reservation_confirmed_admin_telegram");
    expect(alert).toMatchObject({
      attempts: 1,
      lastErrorCode: "delivery_transient",
      status: "retrying",
    });
    expect(alert?.nextAttemptAt).toEqual(new Date("2052-01-01T00:01:00.000Z"));
    expect(email.listDelivered()).toHaveLength(2);
  });

  it("fails permanently, never as an email, when no Telegram adapter is wired", async () => {
    enableTelegram();
    const outbox = createMockNotificationOutbox();
    await outbox.writeReservationConfirmed(undefined, {
      guest,
      payment,
      reservation,
    });
    const email = createMockResendEmailAdapter();
    const worker = createNotificationDeliveryWorker(outbox, email, source);

    await worker.processReady();

    expect(email.listDelivered()).toHaveLength(2);
    expect(
      email
        .listDelivered()
        .some((delivered) => delivered.recipient === "-1001234567890")
    ).toBe(false);
    expect(
      outbox
        .list()
        .find(
          (intent) => intent.type === "reservation_confirmed_admin_telegram"
        )
    ).toMatchObject({ lastErrorCode: "delivery_permanent", status: "failed" });
  });
});

describe("Telegram adapter", () => {
  it("classifies rate limits and outages as transient, other refusals as permanent", () => {
    expect(classifyTelegramHttpFailure(429).kind).toBe("transient");
    expect(classifyTelegramHttpFailure(502).kind).toBe("transient");
    expect(classifyTelegramHttpFailure(400).kind).toBe("permanent");
    expect(classifyTelegramHttpFailure(401).kind).toBe("permanent");
    expect(classifyTelegramHttpFailure(403).kind).toBe("permanent");
  });

  it("turns an unexpected transport error into a safe transient failure", async () => {
    const adapter = createTelegramNotificationAdapter({
      send: async () => {
        throw new Error("https://api.telegram.org/bot123456:secret failed");
      },
    });

    const failure = await adapter
      ?.deliver({ chatId: "-100123", idempotencyKey: "id", text: "hola" })
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(TelegramDeliveryError);
    expect(failure).toMatchObject({ safeCode: "delivery_transient" });
    expect(String((failure as Error).message)).not.toContain("secret");
  });

  it("sends plain text to the configured chat through the Bot API", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const adapter = createTelegramNotificationAdapter(
      createTelegramBotApiTransport({ botToken: "123456:token" })
    );

    await adapter?.deliver({
      chatId: "-100123",
      idempotencyKey: "id",
      text: "Nueva reserva <b>*",
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/bot123456:token/sendMessage");
    expect(init.method).toBe("POST");
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      chat_id: "-100123",
      disable_web_page_preview: true,
      text: "Nueva reserva <b>*",
    });
    expect(body).not.toHaveProperty("parse_mode");
  });

  it("reports a refused send as a classified error without the token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 401 }))
    );
    const adapter = createTelegramNotificationAdapter(
      createTelegramBotApiTransport({ botToken: "123456:secret-token" })
    );

    const failure = await adapter
      ?.deliver({ chatId: "-100123", idempotencyKey: "id", text: "hola" })
      .catch((error: unknown) => error);

    expect(failure).toMatchObject({
      kind: "permanent",
      safeCode: "delivery_permanent",
    });
    expect(JSON.stringify(failure)).not.toContain("secret-token");
  });

  it("never calls the network in the mock context", async () => {
    enableTelegram();
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    await getTelegramNotificationAdapter()?.deliver({
      chatId: "-100123",
      idempotencyKey: "id",
      text: "hola",
    });

    expect(fetch).not.toHaveBeenCalled();
  });
});
