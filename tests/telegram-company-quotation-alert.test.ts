import { afterEach, describe, expect, it, vi } from "vitest";

import type { CompanyQuotationRecord } from "@/features/company-quotations";
import {
  createMockNotificationOutbox,
  createMockResendEmailAdapter,
  createMockTelegramNotificationAdapter,
  createNotificationDeliveryWorker,
  notificationEmailTemplateFixture,
  renderCompanyQuotationTelegramMessage,
  type NotificationTemplateDataSource,
} from "@/features/notifications";

const quotation: CompanyQuotationRecord = Object.freeze({
  breakfastQuantity: 3,
  breakfastRequested: true,
  breakfastSubtotalClp: 48_000,
  breakfastUnitPriceClp: 8_000,
  capacity: 4,
  checkIn: "2033-03-10",
  checkOut: "2033-03-12",
  company: "Empresa Telegram SpA",
  contact: "Ana Telegram",
  createdAt: new Date("2033-01-05T12:30:00.000Z"),
  email: "cotizacion-telegram@example.test",
  guestCount: 3,
  id: "quotation-telegram",
  lines: Object.freeze([
    Object.freeze({
      capacity: 2,
      guestCount: 3,
      name: "Habitación Doble",
      nightlyPriceClp: 70_000,
      nights: 2,
      quantity: 2,
      slug: "habitacion-doble",
      subtotalClp: 280_000,
    }),
  ]),
  message: "Facturación a 30 días, por favor.",
  nights: 2,
  phone: "+56 9 8765 4321",
  requireParking: true,
  status: "accepted",
  totalClp: 328_000,
});

const source: NotificationTemplateDataSource = Object.freeze({
  getCompanyQuotationEmailData: async () => quotation,
  getReservationEmailData: async () => ({
    ...notificationEmailTemplateFixture,
    origin: "website" as const,
  }),
});

function enableTelegram() {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:mock-telegram-bot-token");
  vi.stubEnv("TELEGRAM_CHAT_ID", "-1001234567890");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("company quotation Telegram intent", () => {
  it("is not enqueued when Telegram is not configured", async () => {
    const outbox = createMockNotificationOutbox();

    const { outboxIds } = await outbox.writeCompanyQuotationRequested(
      undefined,
      { quotation }
    );

    expect(outboxIds).toHaveLength(2);
    expect(
      outbox
        .list()
        .some((intent) => intent.type === "company_quotation_admin_telegram")
    ).toBe(false);
  });

  it("is enqueued once, next to the two emails, addressed to the chat id", async () => {
    enableTelegram();
    const outbox = createMockNotificationOutbox();

    const first = await outbox.writeCompanyQuotationRequested(undefined, {
      quotation,
    });
    const retried = await outbox.writeCompanyQuotationRequested(undefined, {
      quotation,
    });

    const telegram = outbox
      .list()
      .filter((intent) => intent.type === "company_quotation_admin_telegram");
    expect(telegram).toHaveLength(1);
    expect(telegram[0]).toMatchObject({
      quotationId: quotation.id,
      recipient: "-1001234567890",
      status: "pending",
    });
    expect(first.outboxIds).toHaveLength(3);
    expect(first.outboxIds).toContain(telegram[0]?.id);
    expect(retried.outboxIds).toEqual(first.outboxIds);
  });
});

describe("company quotation Telegram message", () => {
  it("reports when it was requested, who asked, the stay, each line's arithmetic and the total", () => {
    const text = renderCompanyQuotationTelegramMessage(quotation);

    expect(text).toContain("Nueva cotización empresarial");
    // 12:30 UTC is 09:30 in America/Santiago during its summer time.
    expect(text).toMatch(/Cotizada el: 5 de enero de 2033.*09:30/);
    expect(text).toContain("Empresa: Empresa Telegram SpA");
    expect(text).toContain("Contacto: Ana Telegram");
    expect(text).toContain("Correo: cotizacion-telegram@example.test");
    expect(text).toContain("Entrada: 10 de marzo de 2033");
    expect(text).toContain("Salida: 12 de marzo de 2033 (2 noches)");
    expect(text).toContain("Personas: 3");
    expect(text).toContain("Estacionamiento: Sí");
    expect(text).toContain(
      "- 2 x Habitación Doble: CLP 70.000 x 2 noches = CLP 280.000"
    );
    expect(text).toContain("- Desayuno: 3 x CLP 8.000 x 2 noches = CLP 48.000");
    expect(text).toContain("Total estimado: CLP 328.000");
    expect(text).toContain("no una reserva confirmada");
  });

  it("leaves out breakfast when it was not requested", () => {
    const text = renderCompanyQuotationTelegramMessage({
      ...quotation,
      breakfastQuantity: undefined,
      breakfastRequested: false,
      breakfastSubtotalClp: 0,
      breakfastUnitPriceClp: undefined,
    });

    expect(text).not.toContain("Desayuno");
    expect(text).not.toContain("undefined");
  });

  it("keeps the phone and the free-text message in the email only", () => {
    const text = renderCompanyQuotationTelegramMessage(quotation);

    expect(text).not.toContain(quotation.phone);
    expect(text).not.toContain(quotation.message);
  });
});

describe("company quotation Telegram delivery", () => {
  it("delivers the alert alongside both emails, each through its own adapter", async () => {
    enableTelegram();
    const outbox = createMockNotificationOutbox();
    await outbox.writeCompanyQuotationRequested(undefined, { quotation });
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

    expect(email.listDelivered()).toHaveLength(2);
    expect(telegram.listDelivered()).toHaveLength(1);
    expect(telegram.listDelivered()[0]).toMatchObject({
      chatId: "-1001234567890",
    });
    expect(telegram.listDelivered()[0]?.text).toContain("Empresa Telegram SpA");
    expect(outbox.list().every((intent) => intent.status === "delivered")).toBe(
      true
    );
  });

  it("fails permanently, never as an email, when the quotation cannot be read", async () => {
    enableTelegram();
    const outbox = createMockNotificationOutbox();
    await outbox.writeCompanyQuotationRequested(undefined, { quotation });
    const telegram = createMockTelegramNotificationAdapter();
    const worker = createNotificationDeliveryWorker(
      outbox,
      createMockResendEmailAdapter(),
      { ...source, getCompanyQuotationEmailData: async () => null },
      undefined,
      undefined,
      telegram
    );

    await worker.processReady();

    expect(telegram.listDelivered()).toHaveLength(0);
    expect(
      outbox
        .list()
        .find((intent) => intent.type === "company_quotation_admin_telegram")
    ).toMatchObject({ lastErrorCode: "delivery_permanent", status: "failed" });
  });
});
