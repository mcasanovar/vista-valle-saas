import { describe, expect, it } from "vitest";

import {
  addLodgingDays,
  createLodgingInterval,
  createMockRoomLockGateway,
  type MockRoomLockOperationContext,
} from "@/features/availability";
import {
  couponStatus,
  couponToday,
  CouponCoversTotalError,
  CouponInputError,
  CouponUnavailableError,
  generateCouponCode,
  maxCouponExpiry,
  normalizeCouponCode,
  parseNewCouponInput,
} from "@/features/coupons/coupon";
import { createMockCouponLedger } from "@/features/coupons/coupon-repository";
import { createMockFintocPaymentRepository } from "@/features/payments/fintoc-payment-repository";
import { releaseAbandonedCheckout } from "@/features/payments/release-abandoned-checkout";
import {
  createMockGuestRepository,
  createMockHoldRepository,
  createMockReservationRepository,
  createMultiRoomPayAtPropertyReservation,
  createPaymentHold,
  releaseFailedPayNowHold,
  transitionReservationState,
} from "@/features/reservations";

const ROOM = Object.freeze({
  capacity: 2,
  id: "room-a",
  nightlyPriceClp: 50_000,
});

const GUEST = Object.freeze({
  email: "huesped@example.test",
  firstName: "Ana",
  guestCount: 1,
  lastName: "Pérez",
  phone: "+56 9 1234 5678",
});

const today = couponToday();
const day = (offset: number) => String(addLodgingDays(today, offset));

async function setUp(
  terms: Readonly<{
    discountType: "amount" | "percent";
    discountValue: number;
    expiresOn?: string;
  }>
) {
  const coupons = createMockCouponLedger();
  const coupon = await coupons.create({
    actorUserId: "admin",
    code: generateCouponCode(),
    expiresOn: maxCouponExpiry(today),
    ...terms,
  });
  const reservationRepository = createMockReservationRepository(
    undefined,
    coupons
  );
  const guestRepository =
    createMockGuestRepository<MockRoomLockOperationContext>();
  const roomLockGateway = createMockRoomLockGateway({
    blocks: [],
    holds: [],
    reservations: [],
  });
  const book = (offset: number) =>
    createMultiRoomPayAtPropertyReservation({
      couponCode: coupon.code,
      guestCandidate: GUEST,
      guestRepository,
      interval: createLodgingInterval(day(offset), day(offset + 2)),
      reservationRepository,
      roomLockGateway,
      rooms: [ROOM],
    });
  const status = async () =>
    couponStatus((await coupons.findByCode(coupon.code))!);
  return {
    book,
    coupon,
    coupons,
    guestRepository,
    reservationRepository,
    roomLockGateway,
    status,
  };
}

describe("coupon rules", () => {
  it("caps the percentage at 100 and the expiry at one year", () => {
    expect(() =>
      parseNewCouponInput({ discountType: "percent", discountValue: 101 })
    ).toThrow(CouponInputError);
    expect(() =>
      parseNewCouponInput({
        discountType: "amount",
        discountValue: 1_000,
        expiresOn: day(400),
      })
    ).toThrow(CouponInputError);
    expect(
      parseNewCouponInput({ discountType: "percent", discountValue: "10" })
        .expiresOn
    ).toBe(maxCouponExpiry(today));
  });

  it("reads a code however the guest types it", () => {
    const code = generateCouponCode();
    expect(normalizeCouponCode(` ${code.toLowerCase()} `)).toBe(code);
    expect(normalizeCouponCode("VV-0000-0000-0000")).toBeNull();
  });
});

describe("coupon lifecycle", () => {
  it("lets only one of two simultaneous bookings take the coupon", async () => {
    const context = await setUp({ discountType: "percent", discountValue: 50 });
    const results = await Promise.allSettled([
      context.book(5),
      context.book(20),
    ]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
  });

  it("refuses a code that was never issued", async () => {
    const context = await setUp({ discountType: "percent", discountValue: 50 });
    await expect(
      createMultiRoomPayAtPropertyReservation({
        couponCode: generateCouponCode(),
        guestCandidate: GUEST,
        guestRepository: context.guestRepository,
        interval: createLodgingInterval(day(5), day(7)),
        reservationRepository: context.reservationRepository,
        roomLockGateway: context.roomLockGateway,
        rooms: [ROOM],
      })
    ).rejects.toThrow(CouponUnavailableError);
  });

  it("takes the coupon with the reservation and refuses a second use", async () => {
    const context = await setUp({ discountType: "percent", discountValue: 10 });
    const { payment, reservation } = await context.book(5);

    expect(reservation.totalClp).toBe(90_000);
    expect(payment.amountClp).toBe(90_000);
    expect(await context.status()).toBe("reserved");
    await expect(context.book(20)).rejects.toThrow(CouponUnavailableError);
  });

  it("burns it when the payment is registered", async () => {
    const context = await setUp({
      discountType: "amount",
      discountValue: 7_000,
    });
    const { reservation } = await context.book(5);

    await context.reservationRepository.approvePayAtPropertyPayment!(
      reservation.id
    );

    expect(await context.status()).toBe("redeemed");
  });

  it("frees it when an unpaid reservation is cancelled", async () => {
    const context = await setUp({
      discountType: "amount",
      discountValue: 7_000,
    });
    const { reservation } = await context.book(5);

    await transitionReservationState({
      reservationId: reservation.id,
      reservationRepository: context.reservationRepository,
      roomLockGateway: context.roomLockGateway,
      to: "no_show",
    });

    expect(await context.status()).toBe("available");
    // The order still says which coupon it was booked with.
    const stored = await context.reservationRepository.getReservationById(
      reservation.id
    );
    expect(stored?.coupon?.code).toBe(context.coupon.code);
    expect(stored?.coupon?.released).toBe(true);
  });

  it("refuses a stay that ends after the expiry", async () => {
    const context = await setUp({
      discountType: "percent",
      discountValue: 10,
      expiresOn: day(6),
    });
    await expect(context.book(5)).rejects.toThrow(CouponUnavailableError);
    expect(await context.status()).toBe("available");
  });

  it("holds it during an online checkout and frees it if the payment fails", async () => {
    const context = await setUp({ discountType: "percent", discountValue: 25 });
    const holdRepository = createMockHoldRepository(context.coupons);
    const hold = await createPaymentHold({
      guestCandidate: { ...GUEST, couponCode: context.coupon.code },
      guestRepository: context.guestRepository,
      holdDurationMinutes: 15,
      holdRepository,
      interval: createLodgingInterval(day(5), day(7)),
      roomLockGateway: context.roomLockGateway,
      rooms: [ROOM],
    });
    expect(hold.totalClp).toBe(75_000);
    expect(await context.status()).toBe("reserved");

    await releaseFailedPayNowHold({
      hold,
      holdRepository,
      roomLockGateway: context.roomLockGateway,
    });

    expect(await context.status()).toBe("available");
  });

  it("frees the room and the coupon when the payment is abandoned", async () => {
    const context = await setUp({ discountType: "percent", discountValue: 25 });
    const holdRepository = createMockHoldRepository(context.coupons);
    const paymentRepository = createMockFintocPaymentRepository();
    const hold = await createPaymentHold({
      guestCandidate: { ...GUEST, couponCode: context.coupon.code },
      guestRepository: context.guestRepository,
      holdDurationMinutes: 15,
      holdRepository,
      interval: createLodgingInterval(day(5), day(7)),
      roomLockGateway: context.roomLockGateway,
      rooms: [ROOM],
    });
    const payment = await paymentRepository.createPendingPayment({
      amountClp: hold.totalClp,
      externalReference: hold.id,
      holdId: hold.id,
      id: crypto.randomUUID(),
      provider: "mercado_pago",
    });
    const release = (abandoned: boolean) =>
      releaseAbandonedCheckout({
        abandonCheckoutSession: async () => abandoned,
        holdRepository,
        paymentId: payment.id,
        paymentRepository,
        roomLockGateway: context.roomLockGateway,
      });

    // Money on its way: nothing is touched.
    expect(await release(false)).toBe("in_progress");
    expect(await context.status()).toBe("reserved");

    expect(await release(true)).toBe("released");
    expect(await context.status()).toBe("available");
    await context.book(5);
    expect(await context.status()).toBe("reserved");
  });

  it("does not open an online payment for a total of zero", async () => {
    const context = await setUp({
      discountType: "percent",
      discountValue: 100,
    });
    await expect(
      createPaymentHold({
        guestCandidate: { ...GUEST, couponCode: context.coupon.code },
        guestRepository: context.guestRepository,
        holdDurationMinutes: 15,
        holdRepository: createMockHoldRepository(context.coupons),
        interval: createLodgingInterval(day(5), day(7)),
        roomLockGateway: context.roomLockGateway,
        rooms: [ROOM],
      })
    ).rejects.toThrow(CouponCoversTotalError);
    expect(await context.status()).toBe("available");
  });
});
