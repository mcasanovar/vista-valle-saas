import { describe, expect, it } from "vitest";

import { aggregateMockMonthlySummary } from "@/features/admin/dashboard";
import {
  createLodgingInterval,
  createMockRoomLockGateway,
  type MockRoomLockOperationContext,
} from "@/features/availability";
import {
  amountDueClp,
  createMockGuestRepository,
  createMockReservationRepository,
  createMultiRoomPayAtPropertyReservation,
  editReservationInvoice,
  invoiceAmountsOf,
  transitionReservationState,
} from "@/features/reservations";
import { renderNewReservationTelegramMessage } from "@/features/notifications/telegram-message-renderer";

const ROOM = Object.freeze({
  capacity: 2,
  id: "room-a",
  nightlyPriceClp: 100_000,
});

const GUEST = Object.freeze({
  email: "ana@example.com",
  firstName: "Ana",
  guestCount: 2,
  lastName: "Perez",
  phone: "+56 9 1234 5678",
});

const INVOICE = Object.freeze({
  businessActivity: "Comercio",
  email: "facturacion@example.com",
  name: "Empresa SpA",
  phone: "+56 9 1111 2222",
  rut: "76086428-5",
});

async function setUp(invoiceRequest?: typeof INVOICE) {
  const reservationRepository = createMockReservationRepository();
  const { reservation, payment } =
    await createMultiRoomPayAtPropertyReservation({
      guestCandidate: GUEST,
      guestRepository:
        createMockGuestRepository<MockRoomLockOperationContext>(),
      interval: createLodgingInterval("2026-10-05", "2026-10-06"),
      invoiceRequest,
      origin: "website",
      reservationRepository,
      roomLockGateway: createMockRoomLockGateway(),
      rooms: [ROOM],
    });
  const pending = () =>
    reservationRepository.getPendingPayAtPropertyPaymentByReservationId!(
      reservation.id
    );
  const setInvoice = (requested: boolean) =>
    editReservationInvoice({
      input: { ...INVOICE, requested, reservationId: reservation.id },
      reservationRepository,
    });
  return { payment, pending, reservation, reservationRepository, setInvoice };
}

describe("invoice IVA", () => {
  it("adds 19 % on top of the net value", () => {
    expect(invoiceAmountsOf(100_000)).toEqual({
      netClp: 100_000,
      totalClp: 119_000,
      vatClp: 19_000,
    });
    expect(amountDueClp(100_000, false)).toBe(100_000);
    expect(amountDueClp(100_000, true)).toBe(119_000);
  });

  it("charges the IVA on a reservation created with an invoice, keeping the net total", async () => {
    const { payment, reservation } = await setUp(INVOICE);
    expect(reservation.totalClp).toBe(100_000);
    expect(payment.amountClp).toBe(119_000);
  });

  it("adjusts the pending balance when the invoice is added and removed", async () => {
    const { pending, setInvoice } = await setUp();

    await setInvoice(true);
    expect((await pending())?.amountClp).toBe(119_000);

    await setInvoice(false);
    expect((await pending())?.amountClp).toBe(100_000);
  });

  it("opens a pending balance for the IVA when the net value was already paid", async () => {
    const { pending, reservation, reservationRepository, setInvoice } =
      await setUp();
    await reservationRepository.approvePayAtPropertyPayment!(reservation.id);

    await setInvoice(true);

    expect((await pending())?.amountClp).toBe(19_000);
  });

  it("accepts an invoice on a completed reservation", async () => {
    const { pending, reservation, reservationRepository, setInvoice } =
      await setUp();
    await transitionReservationState({
      reservationId: reservation.id,
      reservationRepository,
      roomLockGateway: createMockRoomLockGateway(),
      to: "completed",
    });

    const updated = await setInvoice(true);

    expect(updated.invoiceRequest).toBeDefined();
    expect((await pending())?.amountClp).toBe(119_000);
  });

  it("sums the IVA of the period's valid invoiced reservations", () => {
    const base = {
      checkOut: "2026-10-08",
      origin: "website" as const,
      payments: [],
      roomId: "room-a",
    };
    const summary = aggregateMockMonthlySummary(
      [
        { ...base, checkIn: "2026-10-05", id: "a", invoicedNetClp: 100_000, status: "confirmed" },
        { ...base, checkIn: "2026-10-06", id: "b", status: "confirmed" },
        { ...base, checkIn: "2026-10-07", id: "c", invoicedNetClp: 50_000, status: "cancelled" },
        { ...base, checkIn: "2026-11-01", id: "d", invoicedNetClp: 80_000, status: "confirmed" },
      ],
      [],
      { from: "2026-10-01", to: "2026-10-31" }
    );
    expect(summary.invoiceVatClp).toBe(19_000);
  });

  it("reports net, IVA and total on the Telegram alert", () => {
    const message = renderNewReservationTelegramMessage({
      checkIn: "2026-10-05",
      checkOut: "2026-10-06",
      createdAt: new Date("2026-10-01T12:00:00Z"),
      invoiceVatClp: 19_000,
      items: [],
      nights: 1,
      origin: "website",
      publicId: "VV-1",
      totalClp: 100_000,
    });
    expect(message).toMatch(/Total neto: .*100\.000/);
    expect(message).toMatch(/IVA 19 %: .*19\.000/);
    expect(message).toMatch(/Total con factura: .*119\.000/);
  });
});
