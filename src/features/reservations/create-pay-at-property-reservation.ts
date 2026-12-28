import type { LodgingInterval, RoomLockGateway } from "@/features/availability";
import { parseRequestedCouponCode } from "@/features/coupons/coupon";
import type { NotificationOutboxWriter } from "@/features/notifications";
import type { RoomReadModel } from "@/features/rooms";

import type { GuestRepository } from "./guest-repository";
import {
  computeMultiRoomReservationPricing,
  type ReservationCharge,
} from "./pricing";
import type {
  ExternalReservationPlatform,
  PayAtPropertyPayment,
  ReservationRecord,
  ReservationOrigin,
  ReservationRepository,
} from "./reservation-repository";
import { assertGuestCountWithinCapacity } from "./capacity";
import { parseGuestInput } from "./guest";

export type CreatePayAtPropertyReservationRoom = Pick<
  RoomReadModel,
  "capacity" | "id" | "nightlyPriceClp"
> &
  Readonly<{
    /** Guests assigned to this specific room (see `room-occupancy-pricing` spec); its nightly price MUST already be resolved for this occupancy. Defaults to 1 for callers that don't track per-room occupancy (e.g. channel-sync imports). */
    guestCount?: number;
    /** `true` when `nightlyPriceClp` is a value an administrator fixed by hand for an external-channel reservation rather than the room's resolved rate; carried through to the persisted line's provenance flag. */
    nightlyPriceManual?: boolean;
  }>;

export type CreatePayAtPropertyReservationParams<TContext> = Readonly<{
  actorUserId?: string;
  charges?: readonly ReservationCharge[];
  generatePublicId?: () => string;
  guestCandidate: unknown;
  guestRepository: GuestRepository<TContext>;
  interval: LodgingInterval;
  reservationRepository: ReservationRepository<TContext>;
  room: CreatePayAtPropertyReservationRoom;
  roomLockGateway: RoomLockGateway<TContext>;
  origin?: ReservationOrigin;
  notificationOutboxWriter?: NotificationOutboxWriter<TContext>;
  /** Channel-sync-only; see `CreateConfirmedPayAtPropertyReservationInput`. */
  paymentStatus?: "pending" | "approved";
  paymentProvider?: string;
  externalPlatform?: ExternalReservationPlatform;
  externalRef?: string;
}>;

export type CreateMultiRoomPayAtPropertyReservationParams<TContext> = Omit<
  CreatePayAtPropertyReservationParams<TContext>,
  "room" | "charges"
> &
  Readonly<{
    chargesByRoom?: ReadonlyMap<string, readonly ReservationCharge[]>;
    couponCode?: unknown;
    invoiceRequest?: unknown;
    rooms: readonly CreatePayAtPropertyReservationRoom[];
  }>;

export type ConfirmedPayAtPropertyReservation = Readonly<{
  /**
   * Outbox rows enqueued for this reservation's confirmation emails, so the
   * caller can attempt their delivery once the transaction has committed.
   * Empty when no notification writer was provided.
   */
  notificationOutboxIds: readonly string[];
  /** `PendingPayAtPropertyPayment` unless `params.paymentStatus` is `"approved"` (channel-sync only). */
  payment: PayAtPropertyPayment;
  reservation: ReservationRecord;
}>;

/**
 * Whether a confirmed reservation of this origin notifies anyone at all.
 *
 * Only a booking the guest made on the website does: every other origin
 * reaches the system because an administrator typed it in after agreeing
 * it by phone, WhatsApp, Airbnb or Booking, so a confirmation would
 * duplicate what the guest already knows - or surprise someone who never
 * gave Vista Valle their address - and the administrative alert would
 * notify the very person who just created the reservation.
 */
export function reservationOriginNotifiesOnConfirmation(
  origin: ReservationOrigin
) {
  return origin === "website";
}

/** Cryptographically random, externally visible reservation identifier. */
export function generateReservationPublicId() {
  return `VV-${crypto.randomUUID()}`;
}

const publicReservationIdPattern =
  /^VV-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isPublicReservationId(value: string) {
  return publicReservationIdPattern.test(value);
}

function normalizeInvoiceRequest(candidate: unknown) {
  if (candidate === undefined) return undefined;
  if (!candidate || typeof candidate !== "object")
    throw new Error("Invalid invoice request");
  const value = candidate as Record<string, unknown>;
  const fields = ["name", "rut", "phone", "businessActivity", "email"] as const;
  const normalized = Object.fromEntries(
    fields.map((field) => [field, String(value[field] ?? "").trim()])
  ) as Record<(typeof fields)[number], string>;
  if (fields.some((field) => !normalized[field]))
    throw new Error("Invoice request fields are required");
  if (!/^\S+@\S+\.\S+$/.test(normalized.email))
    throw new Error("Invalid invoice email");
  const compactRut = normalized.rut.replace(/[^0-9kK]/g, "").toUpperCase();
  const body = compactRut.slice(0, -1);
  const verifier = compactRut.slice(-1);
  let sum = 0;
  let multiplier = 2;
  for (const digit of [...body].reverse()) {
    sum += Number(digit) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const expected = String(11 - (sum % 11))
    .replace("10", "K")
    .replace("11", "0");
  if (!/^\d{7,8}[0-9K]$/.test(compactRut) || verifier !== expected)
    throw new Error("Invalid Chilean RUT");
  return Object.freeze(normalized);
}

/**
 * The only MVP web booking command. It always produces a WEBSITE,
 * CONFIRMED, PAY_AT_PROPERTY reservation and a separate PENDING payment;
 * it intentionally has no client-controlled total, status, origin, or
 * payment-mode input, and cannot initiate PAY_NOW.
 */
export async function createPayAtPropertyReservation<TContext>(
  params: CreatePayAtPropertyReservationParams<TContext>
): Promise<ConfirmedPayAtPropertyReservation> {
  return createMultiRoomPayAtPropertyReservation({
    ...params,
    chargesByRoom: new Map([[params.room.id, params.charges ?? []]]),
    rooms: [params.room],
  });
}

/** Creates all selected room items, payment, and side effects under one stable multi-room lock. */
export async function createMultiRoomPayAtPropertyReservation<TContext>(
  params: CreateMultiRoomPayAtPropertyReservationParams<TContext>
): Promise<ConfirmedPayAtPropertyReservation> {
  const {
    chargesByRoom = new Map(),
    actorUserId,
    generatePublicId = generateReservationPublicId,
    guestCandidate,
    guestRepository,
    interval,
    reservationRepository,
    rooms,
    roomLockGateway,
    origin = "website",
    notificationOutboxWriter,
    paymentStatus,
    paymentProvider,
    externalPlatform,
    externalRef,
  } = params;
  const guest = parseGuestInput(guestCandidate);
  for (const room of rooms) {
    assertGuestCountWithinCapacity(room.guestCount ?? 1, room.capacity);
  }
  const pricing = computeMultiRoomReservationPricing(
    interval,
    rooms,
    chargesByRoom
  );
  const invoiceRequest = normalizeInvoiceRequest(params.invoiceRequest);
  const couponCode = parseRequestedCouponCode(params.couponCode);

  return roomLockGateway.runExclusiveMany(
    rooms.map((room) => room.id),
    interval,
    async (context) => {
      const persistedGuest = await guestRepository.createGuest(context, guest);
      const created =
        await reservationRepository.createConfirmedPayAtPropertyReservation(
          context,
          {
            actorUserId,
            checkIn: interval.checkIn,
            checkOut: interval.checkOut,
            couponCode,
            guestComment: guest.comment,
            guestCount: guest.guestCount,
            guestId: persistedGuest.id,
            items: pricing.items,
            invoiceRequest,
            publicId: generatePublicId(),
            origin,
            paymentStatus,
            paymentProvider,
            externalPlatform,
            externalRef,
          }
        );
      if (
        !notificationOutboxWriter ||
        !reservationOriginNotifiesOnConfirmation(created.reservation.origin)
      )
        return { ...created, notificationOutboxIds: [] };

      try {
        const { outboxIds } =
          await notificationOutboxWriter.writeReservationConfirmed(context, {
            guest: persistedGuest,
            payment: created.payment,
            reservation: created.reservation,
          });
        return { ...created, notificationOutboxIds: outboxIds };
      } catch (error) {
        await reservationRepository.rollbackConfirmedPayAtPropertyReservation?.(
          context,
          created
        );
        await guestRepository.rollbackGuest?.(context, persistedGuest);
        throw error;
      }
    }
  );
}
