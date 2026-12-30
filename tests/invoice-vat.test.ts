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
  uncollectedVatClp,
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

  it("collects the net value plus the IVA when the invoice is added before the payment", async () => {
    const { reservation, reservationRepository, setInvoice } = await setUp();
    await setInvoice(true);

    const collected =
      await reservationRepository.approvePayAtPropertyPayment!(reservation.id);

    expect(collected.amountClp).toBe(119_000);
  });

  it("collects only the IVA when the net value was already paid", async () => {
    const { reservation, reservationRepository, setInvoice } = await setUp();
    await reservationRepository.approvePayAtPropertyPayment!(reservation.id);
    await setInvoice(true);

    const collected =
      await reservationRepository.approvePayAtPropertyPayment!(reservation.id);

    expect(collected.amountClp).toBe(19_000);
    expect(
      await reservationRepository.getApprovedPaymentsTotalClp!(reservation.id)
    ).toBe(119_000);
  });

  it("knows how much of the IVA the approved payments do not cover yet", () => {
    expect(uncollectedVatClp(100_000, 0)).toBe(19_000);
    expect(uncollectedVatClp(100_000, 100_000)).toBe(19_000);
    expect(uncollectedVatClp(100_000, 110_000)).toBe(9_000);
    expect(uncollectedVatClp(100_000, 119_000)).toBe(0);
    expect(uncollectedVatClp(100_000, 150_000)).toBe(0);
  });

  it("counts every invoice's IVA once in the period's total earned", () => {
    const base = {
      checkIn: "2026-10-05",
      checkOut: "2026-10-08",
      origin: "website" as const,
      roomId: "room-a",
      status: "confirmed" as const,
    };
    const approved = (amountClp: number) =>
      [{ amountClp, status: "approved" as const }];
    const summary = aggregateMockMonthlySummary(
      [
        { ...base, id: "no-invoice", payments: approved(50_000) },
        { ...base, id: "paid-with-iva", invoicedNetClp: 100_000, payments: approved(119_000) },
        { ...base, id: "paid-net-only", invoicedNetClp: 200_000, payments: approved(200_000) },
        { ...base, id: "unpaid", invoicedNetClp: 10_000, payments: [] },
        { ...base, id: "cancelled", invoicedNetClp: 70_000, payments: [], status: "cancelled" },
      ],
      [],
      { from: "2026-10-01", to: "2026-10-31" }
    );
    expect(summary.approvedRevenueClp).toBe(369_000);
    // Plus the 38.000 and 1.900 of IVA that no payment includes yet.
    expect(summary.totalEarnedClp).toBe(408_900);
  });

  it("raises the total earned by the IVA when the invoice comes after the payment, and keeps it once that IVA is collected", async () => {
    const { reservation, reservationRepository, setInvoice } = await setUp();
    const totalEarned = async () => {
      const [current, approvedClp] = await Promise.all([
        reservationRepository.getReservationById(reservation.id),
        reservationRepository.getApprovedPaymentsTotalClp!(reservation.id),
      ]);
      return aggregateMockMonthlySummary(
        [
          {
            checkIn: current!.checkIn,
            checkOut: current!.checkOut,
            id: current!.id,
            ...(current!.invoiceRequest
              ? { invoicedNetClp: current!.totalClp }
              : {}),
            origin: "website",
            payments: [{ amountClp: approvedClp, status: "approved" }],
            roomId: ROOM.id,
            status: "confirmed",
          },
        ],
        [],
        { from: "2026-10-01", to: "2026-10-31" }
      ).totalEarnedClp;
    };

    await reservationRepository.approvePayAtPropertyPayment!(reservation.id);
    expect(await totalEarned()).toBe(100_000);

    await setInvoice(true);
    expect(await totalEarned()).toBe(119_000);

    await reservationRepository.approvePayAtPropertyPayment!(reservation.id);
    expect(await totalEarned()).toBe(119_000);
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
