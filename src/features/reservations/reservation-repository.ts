import {
  createLodgingInterval,
  type MockRoomLockOperationContext,
} from "@/features/availability";

import {
  netAfterCouponClp,
  type AppliedCoupon,
} from "@/features/coupons/coupon";
import {
  createMockCouponLedger,
  getCanonicalMockCouponLedger,
  type MockCouponLedger,
} from "@/features/coupons/coupon-repository";

import { amountDueClp } from "./invoice-amounts";
import type { ReservationItemPricingResult } from "./pricing";

export type ReservationStatus =
  | "cancelled"
  | "completed"
  | "confirmed"
  | "no_show";
export type ReservationOrigin =
  | "website"
  | "airbnb"
  | "booking"
  | "phone"
  | "whatsapp"
  | "admin";
/** Subset of `ReservationOrigin` that can operate an external channel-sync connection; mirrors the `channel` Drizzle enum. */
export type ExternalReservationPlatform = "airbnb" | "booking";

export type PayAtPropertyPayment = Readonly<{
  amountClp: number;
  currency: "CLP";
  externalReference: string;
  id: string;
  mode: "pay_at_property";
  /** `"pay_at_property"` for a guest-collected payment; the connection's platform (e.g. `"airbnb"`) for a channel-sync reservation whose payment was already approved by that platform (see `channel-calendar-sync` design.md decision 2). */
  provider: string;
  reservationId: string;
  /** `"cancelled"` arises for a pending balance a date edit reconciled away (design.md decision 3), or when the reservation it belongs to transitions to `cancelled`/`no_show`; it is never re-approved. */
  status: "pending" | "approved" | "cancelled";
}>;
export type PendingPayAtPropertyPayment = PayAtPropertyPayment &
  Readonly<{ status: "pending" }>;

/**
 * A payment approved through the online-payment flow (see
 * `@/features/payments/fintoc-payment-repository.ts` for the full status
 * lifecycle, which starts against a hold before the reservation exists).
 */
export type ApprovedPayNowPayment = Readonly<{
  amountClp: number;
  currency: "CLP";
  externalReference: string;
  id: string;
  mode: "pay_now";
  provider: string;
  providerPaymentId: string;
  reservationId: string;
  /** `"cancelled"` only arises when the reservation it belongs to transitions to `cancelled` or `no_show` - see `transitionReservationState`'s cancellation branch; it is never re-approved. */
  status: "approved" | "cancelled";
}>;

export type ReservationRecord = Readonly<{
  chargesClp: number;
  checkIn: string;
  checkOut: string;
  /** Discount coupon this reservation holds; `totalClp` already includes it. */
  coupon?: AppliedCoupon;
  createdAt: Date;
  guestComment?: string;
  guestCount: number;
  guestId: string;
  invoiceRequest?: InvoiceRequest;
  id: string;
  /** Frozen room lines. `roomId` and pricing fields below remain for legacy single-room consumers. */
  items: readonly ReservationItemRecord[];
  nightlyPriceClp: number;
  origin: ReservationOrigin;
  paymentMode: "pay_at_property" | "pay_now";
  publicId: string;
  roomId: string;
  status: ReservationStatus;
  totalClp: number;
  updatedAt: Date;
  /** Set only for a reservation created from an inbound channel-sync event; see `CreateConfirmedPayAtPropertyReservationInput`. */
  externalPlatform?: ExternalReservationPlatform;
  externalRef?: string;
}>;

export type ReservationItemRecord = Readonly<{
  chargesClp: number;
  guestCount: number;
  nightlyPriceClp: number;
  /**
   * Provenance of `nightlyPriceClp`, not an amount: `true` when an
   * administrator fixed the nightly value by hand. `nightlyPriceClp` is the
   * effective value either way; this only tells a stay edit to keep it
   * instead of re-resolving the room's current occupancy rate
   * (`reservation-rate-and-channel-editing` design.md decision 1).
   */
  nightlyPriceManual: boolean;
  nights: number;
  roomId: string;
  subtotalClp: number;
}>;

export type InvoiceRequest = Readonly<{
  businessActivity: string;
  email: string;
  name: string;
  phone: string;
  rut: string;
}>;

export type CreateConfirmedPayAtPropertyReservationInput = Readonly<{
  /** Present only for an authenticated administrative creation audit. */
  actorUserId?: string;
  checkIn: string;
  checkOut: string;
  /** Normalized code; the adapter locks, validates and takes the coupon. */
  couponCode?: string;
  guestComment?: string;
  guestCount: number;
  guestId: string;
  items: readonly ReservationItemPricingResult[];
  invoiceRequest?: InvoiceRequest;
  origin?: ReservationOrigin;
  publicId: string;
  /**
   * Channel-sync-only fields (see `channel-calendar-sync` design.md
   * decisions 1-2). `paymentStatus`/`paymentProvider` default to the
   * existing "pending"/"pay_at_property" behavior when omitted, so every
   * caller outside channel sync is unaffected. `externalPlatform`/
   * `externalRef` identify the inbound event this reservation was created
   * from, for idempotent re-polling.
   */
  paymentStatus?: "pending" | "approved";
  paymentProvider?: string;
  externalPlatform?: ExternalReservationPlatform;
  externalRef?: string;
}>;

/**
 * Confirms a reservation (one or more rooms, always a single payment for
 * the total — see `add-mercado-pago-checkout-pro` design.md decision 1)
 * from an already-locked, already-priced `reservation_holds` row (see
 * `createPaymentHold` in `./create-hold.ts`) once its online payment has
 * succeeded. The implementation updates the existing pending payment row
 * (`paymentId`) in place rather than creating a new one, so
 * `payments.hold_id` and the newly-set `payments.reservation_id` both
 * point at this reservation.
 */
export type CreateConfirmedPayNowReservationInput = Readonly<{
  checkIn: string;
  checkOut: string;
  guestCount: number;
  guestId: string;
  items: readonly ReservationItemPricingResult[];
  /** The hold being confirmed, which may carry a coupon. */
  holdId?: string;
  paymentExternalReference: string;
  paymentId: string;
  /** e.g. `"fintoc"` or `"mercado_pago"`. */
  paymentProvider: string;
  providerPaymentId: string;
  publicId: string;
}>;

export type ReservationStateTransition = Readonly<{
  actorUserId?: string;
  reservationId: string;
  to: Exclude<ReservationStatus, "confirmed">;
}>;

/**
 * The single pending `pay_at_property` balance a date edit must reconcile
 * (design.md decision 3): `"set_pending"` creates it (if none exists) or
 * updates its amount to `amountClp`; `"cancel_pending"` cancels the
 * existing row because the recalculated balance dropped to zero or below
 * (a payment's `amountClp` must stay positive, so a zero balance is
 * represented by cancelling, not zeroing, the row); `"none"` leaves
 * payments untouched. Approved payments are never mutated in any case.
 */
export type ReservationDateEditPaymentAction =
  | Readonly<{ type: "none" }>
  | Readonly<{ type: "set_pending"; amountClp: number }>
  | Readonly<{ type: "cancel_pending" }>;

/**
 * Recalculated, server-authoritative pricing and financial action to
 * persist for a stay edit (see
 * `@/features/reservations/edit-reservation-stay`). `items` is the
 * **complete requested set** of room lines - not a mirror of the rows that
 * already exist - each with its recalculated `guestCount`,
 * `nightlyPriceClp`, `nights`, `chargesClp`, and `totalClp`. The
 * repository diffs it against the persisted items and applies the
 * difference: a room absent from `items` is removed, a room present only
 * in `items` is added, and a room in both is updated. The repository never
 * receives (or trusts) a caller-supplied total or payment amount.
 */
export type EditReservationStayTransactionInput = Readonly<{
  actorUserId?: string;
  /** Persisted sum of approved payments used to compute `paymentAction` - recorded verbatim in the audit event (task 2.4), never re-derived by the repository. */
  approvedPaymentsClp: number;
  checkIn: string;
  checkOut: string;
  items: readonly ReservationItemPricingResult[];
  /** `max(approvedPaymentsClp - newTotalClp, 0)`, for the audit event only; never mutates a payment. */
  overpaymentClp: number;
  paymentAction: ReservationDateEditPaymentAction;
  /** The reservation's single open `pay_at_property` pending payment, if any (see `getPendingPayAtPropertyPaymentByReservationId`). Required to target `"set_pending"`/`"cancel_pending"` at the right row. */
  pendingPayAtPropertyPaymentId?: string;
  reservationId: string;
}>;

/**
 * Recalculated lines and financial action to persist for a nightly-value
 * edit. `items` is the complete set of the reservation's rooms, each already
 * repriced over the reservation's unchanged interval, so the repository
 * updates every line and never adds or removes one - the stay is untouched.
 * `previousRates` and `previousTotalClp` exist for the audit event only.
 * The repository never receives a caller-supplied total or payment amount.
 */
export type EditReservationNightlyRatesTransactionInput = Readonly<{
  actorUserId?: string;
  /** Persisted sum of approved payments used to compute `paymentAction`; recorded verbatim in the audit event. */
  approvedPaymentsClp: number;
  items: readonly ReservationItemPricingResult[];
  /** `max(approvedPaymentsClp - newTotalClp, 0)`, for the audit event only; never mutates a payment. */
  overpaymentClp: number;
  paymentAction: ReservationDateEditPaymentAction;
  /** The reservation's single open `pay_at_property` pending payment, if any. */
  pendingPayAtPropertyPaymentId?: string;
  /**
   * Set only when an origin correction is dropping hand-set values: the
   * reservation's origin is written in the same transaction as the reprice, so
   * a failure leaves both untouched (`reservation-rate-and-channel-editing`
   * spec "El valor fijado a mano se suelta al salir de un canal externo").
   */
  origin?: ReservationOrigin;
  /** The origin before the correction, for the audit event; set alongside `origin`. */
  previousOrigin?: ReservationOrigin;
  /** Each line's nightly value and provenance before this edit, for the audit event. */
  previousRates: readonly Readonly<{
    nightlyPriceClp: number;
    nightlyPriceManual: boolean;
    roomId: string;
  }>[];
  previousTotalClp: number;
  reservationId: string;
}>;

export class ReservationStateTransitionError extends Error {
  readonly code = "INVALID_RESERVATION_STATE_TRANSITION" as const;

  constructor(from: ReservationStatus, to: ReservationStatus) {
    super(`Reservation cannot transition from ${from} to ${to}`);
    this.name = "ReservationStateTransitionError";
  }
}

export class ReservationNotFoundError extends Error {
  readonly code = "RESERVATION_NOT_FOUND" as const;

  constructor(reservationId: string) {
    super(`Reservation not found: ${reservationId}`);
    this.name = "ReservationNotFoundError";
  }
}

/**
 * Persisting a confirmed pay-at-property reservation also persists its
 * independent pending payment in the same room-lock transaction.
 * `createConfirmedPayNowReservation` is the online-payment counterpart: it
 * confirms a reservation from an already-existing hold and payment once
 * Fintoc reports the payment as succeeded (see
 * `@/features/payments/fintoc-checkout.ts`).
 */
export type ReservationRepository<TContext> = Readonly<{
  createConfirmedPayAtPropertyReservation: (
    context: TContext,
    input: CreateConfirmedPayAtPropertyReservationInput
  ) => Promise<
    Readonly<{
      /** `PendingPayAtPropertyPayment` unless `input.paymentStatus` is `"approved"` (channel-sync only; see design.md decision 2). */
      payment: PayAtPropertyPayment;
      reservation: ReservationRecord;
    }>
  >;
  createConfirmedPayNowReservation: (
    context: TContext,
    input: CreateConfirmedPayNowReservationInput
  ) => Promise<
    Readonly<{
      payment: ApprovedPayNowPayment;
      reservation: ReservationRecord;
    }>
  >;
  getReservationById: (id: string) => Promise<ReservationRecord | null>;
  listReservations?: () => Promise<readonly ReservationRecord[]>;
  getPendingPayAtPropertyPaymentByReservationId?: (
    reservationId: string
  ) => Promise<PendingPayAtPropertyPayment | null>;
  /** Sum of every `approved` payment (pay-at-property or pay-now) recorded for the reservation; the immutable base a date edit's balance is computed against (design.md decision 3). */
  getApprovedPaymentsTotalClp?: (reservationId: string) => Promise<number>;
  approvePayAtPropertyPayment?: (
    reservationId: string
  ) => Promise<PayAtPropertyPayment>;
  restorePendingPayAtPropertyPayment?: (
    reservationId: string
  ) => Promise<PendingPayAtPropertyPayment>;
  rollbackConfirmedPayAtPropertyReservation?: (
    context: TContext,
    created: Readonly<{
      payment: PayAtPropertyPayment;
      reservation: ReservationRecord;
    }>
  ) => Promise<void>;
  transitionReservationState: (
    context: TContext,
    transition: ReservationStateTransition
  ) => Promise<ReservationRecord>;
  /**
   * Atomically updates a reservation's header and its whole set of room
   * items to a recalculated interval/pricing. `input.items` is the
   * complete requested set, so this also adds and removes rooms, not only
   * updates the ones already there. Optional until both adapters land.
   */
  editReservationStay?: (
    context: TContext,
    input: EditReservationStayTransactionInput
  ) => Promise<ReservationRecord>;
  /**
   * Add/edit/remove of a reservation's invoice request
   * (`invoiceRequest: null` clears it) - see
   * `@/features/reservations/edit-reservation-invoice`. Never touches dates,
   * pricing, or status, so it needs no room lock and no `TContext`.
   * `payments` is present only when the invoice was added or removed: the
   * reconciliation of the pending balance, written atomically with it.
   */
  updateInvoiceRequest?: (
    reservationId: string,
    invoiceRequest: InvoiceRequest | null,
    actorUserId?: string,
    payments?: Readonly<{
      paymentAction: ReservationDateEditPaymentAction;
      pendingPayAtPropertyPaymentId?: string;
    }>
  ) => Promise<ReservationRecord>;
  editReservationNightlyRates?: (
    context: TContext,
    input: EditReservationNightlyRatesTransactionInput
  ) => Promise<ReservationRecord>;
  /**
   * Corrects which origin a reservation is attributed to, in the case where no
   * repricing is needed. Like `updateInvoiceRequest`, this touches neither
   * dates, rooms, pricing, payments nor status, so it needs no room lock and no
   * `TContext`. When the correction must drop hand-set nightly values, the
   * caller uses `editReservationNightlyRates` with its `origin` field instead,
   * so both land in one transaction.
   *
   * `externalPlatform` only ever moves with `origin` while it stays an external
   * channel; a correction to a non-channel origin clears it, keeping the
   * `reservations_external_ref_consistent` check satisfied.
   */
  updateReservationOrigin?: (
    reservationId: string,
    origin: ReservationOrigin,
    actorUserId?: string
  ) => Promise<ReservationRecord>;
}>;

type MockReservationStorage = Readonly<{
  /** Every pay-at-property payment row for a reservation - normally one, but a date edit may add a second (a new pending balance) alongside an already-approved payment (design.md decision 3). */
  paymentsByReservationId: Map<string, PayAtPropertyPayment[]>;
  payNowPaymentsByReservationId: Map<string, ApprovedPayNowPayment>;
  publicIds: Set<string>;
  /** Keys are `${externalPlatform}:${externalRef}`; mirrors the `reservations_external_platform_ref_unique` DB constraint (task 1.2). */
  externalRefs: Set<string>;
  reservationsById: Map<string, ReservationRecord>;
}>;

const canonicalReservationStorageKey = Symbol.for(
  "vista-valle.mock.canonical-reservation-storage"
);

function createReservationStorage(): MockReservationStorage {
  return {
    paymentsByReservationId: new Map<string, PayAtPropertyPayment[]>(),
    payNowPaymentsByReservationId: new Map<string, ApprovedPayNowPayment>(),
    publicIds: new Set<string>(),
    externalRefs: new Set<string>(),
    reservationsById: new Map<string, ReservationRecord>(),
  };
}

function getCanonicalReservationStorage(): MockReservationStorage {
  const scope = globalThis as typeof globalThis & {
    [canonicalReservationStorageKey]?: MockReservationStorage;
  };
  return (scope[canonicalReservationStorageKey] ??= createReservationStorage());
}

function paymentReference(publicId: string) {
  return `pay-at-property:${publicId}`;
}

function assertConfirmedTransition(
  from: ReservationStatus,
  to: ReservationStateTransition["to"]
) {
  if (from !== "confirmed") {
    throw new ReservationStateTransitionError(from, to);
  }
}

/** In-memory transactional double used only by the explicit mock context. */
export function createMockReservationRepository(
  storage: MockReservationStorage = createReservationStorage(),
  coupons: MockCouponLedger = createMockCouponLedger()
): ReservationRepository<MockRoomLockOperationContext> {
  /**
   * Applies a reconciled payment action to the in-memory rows. Shared by the
   * stay edit and the nightly-value edit so both reconcile identically; the
   * decision of *which* action to apply is made in the domain, never here.
   */
  const applyPaymentAction = (
    reservation: ReservationRecord,
    paymentAction: ReservationDateEditPaymentAction,
    pendingPayAtPropertyPaymentId?: string
  ) => {
    if (paymentAction.type === "none") return;
    const payments = storage.paymentsByReservationId.get(reservation.id) ?? [];
    const pendingIndex = payments.findIndex((payment) =>
      pendingPayAtPropertyPaymentId
        ? payment.id === pendingPayAtPropertyPaymentId
        : payment.status === "pending"
    );
    if (paymentAction.type === "set_pending") {
      const amountClp = paymentAction.amountClp;
      if (pendingIndex >= 0) {
        const adjusted = Object.freeze({
          ...payments[pendingIndex]!,
          amountClp,
        });
        storage.paymentsByReservationId.set(reservation.id, [
          ...payments.slice(0, pendingIndex),
          adjusted,
          ...payments.slice(pendingIndex + 1),
        ]);
      } else {
        const created: PayAtPropertyPayment = Object.freeze({
          amountClp,
          currency: "CLP",
          externalReference: `${paymentReference(reservation.publicId)}:edit:${crypto.randomUUID()}`,
          id: crypto.randomUUID(),
          mode: "pay_at_property",
          provider: "pay_at_property",
          reservationId: reservation.id,
          status: "pending",
        });
        storage.paymentsByReservationId.set(reservation.id, [
          ...payments,
          created,
        ]);
      }
    } else if (paymentAction.type === "cancel_pending" && pendingIndex >= 0) {
      const cancelled = Object.freeze({
        ...payments[pendingIndex]!,
        status: "cancelled" as const,
      });
      storage.paymentsByReservationId.set(reservation.id, [
        ...payments.slice(0, pendingIndex),
        cancelled,
        ...payments.slice(pendingIndex + 1),
      ]);
    }
  };

  return Object.freeze({
    createConfirmedPayAtPropertyReservation: async (context, input) => {
      if (storage.publicIds.has(input.publicId)) {
        throw new Error("Reservation public identifier collision");
      }
      const externalKey =
        input.externalPlatform && input.externalRef
          ? `${input.externalPlatform}:${input.externalRef}`
          : undefined;
      if (externalKey && storage.externalRefs.has(externalKey)) {
        throw new Error(
          "Reservation external platform/reference collision"
        );
      }

      const createdAt = new Date();
      const items = Object.freeze(
        input.items.map((item) =>
          Object.freeze({
            chargesClp: item.chargesClp,
            guestCount: item.guestCount,
            nightlyPriceClp: item.nightlyPriceClp,
            nightlyPriceManual: item.nightlyPriceManual ?? false,
            nights: item.nights,
            roomId: item.roomId,
            subtotalClp: item.totalClp,
          })
        )
      );
      if (items.length === 0)
        throw new Error("Reservation requires room items");
      const firstItem = items[0]!;
      const reservationId = crypto.randomUUID();
      const itemsTotalClp = items.reduce(
        (total, item) => total + item.subtotalClp,
        0
      );
      const couponDiscountClp = input.couponCode
        ? coupons.claim(
            input.couponCode,
            { checkOut: input.checkOut, netClp: itemsTotalClp },
            { reservationId }
          )
        : 0;
      const reservation: ReservationRecord = Object.freeze({
        chargesClp: firstItem.chargesClp,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        coupon: coupons.findApplied(reservationId),
        createdAt,
        guestComment: input.guestComment,
        guestCount: input.guestCount,
        guestId: input.guestId,
        invoiceRequest: input.invoiceRequest,
        id: reservationId,
        nightlyPriceClp: firstItem.nightlyPriceClp,
        items,
        origin: input.origin ?? "website",
        paymentMode: "pay_at_property",
        publicId: input.publicId,
        roomId: firstItem.roomId,
        status: "confirmed",
        totalClp: itemsTotalClp - couponDiscountClp,
        updatedAt: createdAt,
        externalPlatform: input.externalPlatform,
        externalRef: input.externalRef,
      });
      const payment: PayAtPropertyPayment = Object.freeze({
        amountClp: amountDueClp(
          reservation.totalClp,
          Boolean(reservation.invoiceRequest)
        ),
        currency: "CLP",
        externalReference: paymentReference(reservation.publicId),
        id: crypto.randomUUID(),
        mode: "pay_at_property",
        provider: input.paymentProvider ?? "pay_at_property",
        reservationId: reservation.id,
        status: input.paymentStatus ?? "pending",
      });

      storage.reservationsById.set(reservation.id, reservation);
      storage.paymentsByReservationId.set(reservation.id, [payment]);
      storage.publicIds.add(reservation.publicId);
      if (externalKey) storage.externalRefs.add(externalKey);
      for (const item of items)
        context.recordOccupancy({
          interval: createLodgingInterval(
            reservation.checkIn,
            reservation.checkOut
          ),
          roomId: item.roomId,
          source: "reservation",
          sourceId: reservation.id,
        });
      return Object.freeze({ payment, reservation });
    },
    createConfirmedPayNowReservation: async (context, input) => {
      if (storage.publicIds.has(input.publicId)) {
        throw new Error("Reservation public identifier collision");
      }
      if (input.items.length === 0) {
        throw new Error("Reservation requires room items");
      }

      const createdAt = new Date();
      const items = Object.freeze(
        input.items.map((item) =>
          Object.freeze({
            chargesClp: item.chargesClp,
            guestCount: item.guestCount,
            nightlyPriceClp: item.nightlyPriceClp,
            nightlyPriceManual: item.nightlyPriceManual ?? false,
            nights: item.nights,
            roomId: item.roomId,
            subtotalClp: item.totalClp,
          })
        )
      );
      const firstItem = items[0]!;
      const reservationId = crypto.randomUUID();
      if (input.holdId)
        coupons.moveHoldToReservation(input.holdId, reservationId);
      const coupon = coupons.findApplied(reservationId);
      const reservation: ReservationRecord = Object.freeze({
        chargesClp: firstItem.chargesClp,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        coupon,
        createdAt,
        guestCount: input.guestCount,
        guestId: input.guestId,
        id: reservationId,
        nightlyPriceClp: firstItem.nightlyPriceClp,
        items,
        origin: "website",
        paymentMode: "pay_now",
        publicId: input.publicId,
        roomId: firstItem.roomId,
        status: "confirmed",
        totalClp: netAfterCouponClp(
          coupon,
          items.reduce((total, item) => total + item.subtotalClp, 0)
        ),
        updatedAt: createdAt,
      });
      const payment: ApprovedPayNowPayment = Object.freeze({
        amountClp: reservation.totalClp,
        currency: "CLP",
        externalReference: input.paymentExternalReference,
        id: input.paymentId,
        mode: "pay_now",
        provider: input.paymentProvider,
        providerPaymentId: input.providerPaymentId,
        reservationId: reservation.id,
        status: "approved",
      });

      storage.reservationsById.set(reservation.id, reservation);
      storage.payNowPaymentsByReservationId.set(reservation.id, payment);
      storage.publicIds.add(reservation.publicId);
      for (const item of items)
        context.recordOccupancy({
          interval: createLodgingInterval(input.checkIn, input.checkOut),
          roomId: item.roomId,
          source: "reservation",
          sourceId: reservation.id,
        });
      return Object.freeze({ payment, reservation });
    },
    getReservationById: (id) => {
      const stored = storage.reservationsById.get(id);
      return Promise.resolve(
        stored
          ? Object.freeze({ ...stored, coupon: coupons.findApplied(id) })
          : null
      );
    },
    listReservations: () =>
      Promise.resolve(Object.freeze([...storage.reservationsById.values()])),
    getPendingPayAtPropertyPaymentByReservationId: (reservationId) =>
      Promise.resolve(
        (storage.paymentsByReservationId.get(reservationId) ?? []).find(
          (payment): payment is PendingPayAtPropertyPayment =>
            payment.status === "pending"
        ) ?? null
      ),
    getApprovedPaymentsTotalClp: async (reservationId) => {
      const payAtPropertyTotal = (
        storage.paymentsByReservationId.get(reservationId) ?? []
      )
        .filter((payment) => payment.status === "approved")
        .reduce((sum, payment) => sum + payment.amountClp, 0);
      const payNowPayment =
        storage.payNowPaymentsByReservationId.get(reservationId);
      const payNowAmount =
        payNowPayment?.status === "approved" ? payNowPayment.amountClp : 0;
      return payAtPropertyTotal + payNowAmount;
    },
    approvePayAtPropertyPayment: async (reservationId) => {
      const payments = storage.paymentsByReservationId.get(reservationId) ?? [];
      const index = payments.findIndex(
        (payment) => payment.status === "pending"
      );
      if (index < 0) throw new Error("Pending payment not found");
      const approved = Object.freeze({
        ...payments[index]!,
        status: "approved" as const,
      });
      storage.paymentsByReservationId.set(reservationId, [
        ...payments.slice(0, index),
        approved,
        ...payments.slice(index + 1),
      ]);
      coupons.redeemForReservation(reservationId);
      return approved;
    },
    restorePendingPayAtPropertyPayment: async (reservationId) => {
      const payments = storage.paymentsByReservationId.get(reservationId) ?? [];
      const index = payments.findIndex(
        (payment) => payment.status === "approved"
      );
      if (index < 0) throw new Error("Approved payment not found");
      const pending = Object.freeze({
        ...payments[index]!,
        status: "pending" as const,
      });
      storage.paymentsByReservationId.set(reservationId, [
        ...payments.slice(0, index),
        pending,
        ...payments.slice(index + 1),
      ]);
      return pending;
    },
    rollbackConfirmedPayAtPropertyReservation: async (context, created) => {
      storage.reservationsById.delete(created.reservation.id);
      storage.paymentsByReservationId.delete(created.reservation.id);
      storage.publicIds.delete(created.reservation.publicId);
      coupons.releaseForReservation(created.reservation.id);
      for (const item of created.reservation.items)
        context.removeOccupancy(
          "reservation",
          created.reservation.id,
          item.roomId
        );
    },
    transitionReservationState: async (context, transition) => {
      const current = storage.reservationsById.get(transition.reservationId);
      if (!current)
        throw new ReservationNotFoundError(transition.reservationId);
      assertConfirmedTransition(current.status, transition.to);

      const updated: ReservationRecord = Object.freeze({
        ...current,
        status: transition.to,
        updatedAt: new Date(),
      });
      storage.reservationsById.set(updated.id, updated);
      for (const item of updated.items)
        context.removeOccupancy("reservation", updated.id, item.roomId);

      // Mirrors the Drizzle adapter's cancellation/no_show branch (no audit
      // trail here - this in-memory double keeps none, see line 656 below).
      if (transition.to === "cancelled" || transition.to === "no_show") {
        coupons.releaseForReservation(updated.id);
        const payAtPropertyPayments =
          storage.paymentsByReservationId.get(updated.id) ?? [];
        storage.paymentsByReservationId.set(
          updated.id,
          payAtPropertyPayments.map((payment) =>
            payment.status === "cancelled"
              ? payment
              : Object.freeze({ ...payment, status: "cancelled" as const })
          )
        );
        const payNowPayment = storage.payNowPaymentsByReservationId.get(
          updated.id
        );
        if (payNowPayment && payNowPayment.status !== "cancelled") {
          storage.payNowPaymentsByReservationId.set(
            updated.id,
            Object.freeze({ ...payNowPayment, status: "cancelled" as const })
          );
        }
      }

      return updated;
    },
    editReservationStay: async (context, input) => {
      const current = storage.reservationsById.get(input.reservationId);
      if (!current) throw new ReservationNotFoundError(input.reservationId);

      const items = Object.freeze(
        input.items.map((item) =>
          Object.freeze({
            chargesClp: item.chargesClp,
            guestCount: item.guestCount,
            nightlyPriceClp: item.nightlyPriceClp,
            nightlyPriceManual: item.nightlyPriceManual ?? false,
            nights: item.nights,
            roomId: item.roomId,
            subtotalClp: item.totalClp,
          })
        )
      );
      const firstItem = items[0];
      if (!firstItem) throw new Error("Reservation requires room items");

      const updated: ReservationRecord = Object.freeze({
        ...current,
        chargesClp: firstItem.chargesClp,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        // Derived from the items, never carried over from the previous
        // record - mirrors `toReservationRecord` in the Drizzle adapter, so
        // a stay edit that changes occupancy or the room set reports the
        // same guest count through both implementations.
        guestCount: items.reduce((total, item) => total + item.guestCount, 0),
        items,
        nightlyPriceClp: firstItem.nightlyPriceClp,
        roomId: firstItem.roomId,
        totalClp: netAfterCouponClp(
          coupons.findApplied(input.reservationId),
          items.reduce((total, item) => total + item.subtotalClp, 0)
        ),
        updatedAt: new Date(),
      });
      storage.reservationsById.set(updated.id, updated);

      for (const item of current.items)
        context.removeOccupancy("reservation", updated.id, item.roomId);
      for (const item of updated.items)
        context.recordOccupancy({
          interval: createLodgingInterval(updated.checkIn, updated.checkOut),
          roomId: item.roomId,
          source: "reservation",
          sourceId: updated.id,
        });

      applyPaymentAction(
        updated,
        input.paymentAction,
        input.pendingPayAtPropertyPaymentId
      );

      return updated;
    },
    // `actorUserId` is accepted only to match the production adapter's
    // signature - this in-memory double keeps no audit trail.
    editReservationNightlyRates: async (_context, input) => {
      const current = storage.reservationsById.get(input.reservationId);
      if (!current) throw new ReservationNotFoundError(input.reservationId);

      // The room set and the interval are untouched by a nightly-value edit,
      // so every requested line updates an existing one and occupancy never
      // moves - unlike `editReservationStay`, this records no occupancy.
      const items = Object.freeze(
        input.items.map((item) =>
          Object.freeze({
            chargesClp: item.chargesClp,
            guestCount: item.guestCount,
            nightlyPriceClp: item.nightlyPriceClp,
            nightlyPriceManual: item.nightlyPriceManual ?? false,
            nights: item.nights,
            roomId: item.roomId,
            subtotalClp: item.totalClp,
          })
        )
      );
      const firstItem = items[0];
      if (!firstItem) throw new Error("Reservation requires room items");

      const nextOrigin = input.origin ?? current.origin;
      const keepsExternal =
        nextOrigin === "airbnb" || nextOrigin === "booking";
      const updated: ReservationRecord = Object.freeze({
        ...current,
        chargesClp: firstItem.chargesClp,
        items,
        nightlyPriceClp: firstItem.nightlyPriceClp,
        origin: nextOrigin,
        externalPlatform:
          current.externalPlatform && keepsExternal
            ? (nextOrigin as typeof current.externalPlatform)
            : undefined,
        externalRef:
          current.externalPlatform && keepsExternal
            ? current.externalRef
            : undefined,
        roomId: firstItem.roomId,
        totalClp: netAfterCouponClp(
          coupons.findApplied(input.reservationId),
          items.reduce((total, item) => total + item.subtotalClp, 0)
        ),
        updatedAt: new Date(),
      });
      storage.reservationsById.set(updated.id, updated);

      applyPaymentAction(
        updated,
        input.paymentAction,
        input.pendingPayAtPropertyPaymentId
      );

      return updated;
    },
    updateReservationOrigin: async (reservationId, origin) => {
      const current = storage.reservationsById.get(reservationId);
      if (!current) throw new ReservationNotFoundError(reservationId);

      const updated: ReservationRecord = Object.freeze({
        ...current,
        origin,
        // Only follows `origin` while it stays an external channel, and only
        // when the record already carried it; a correction to any other origin
        // clears it, since a non-channel reservation has no inbound event.
        externalPlatform:
          current.externalPlatform && (origin === "airbnb" || origin === "booking")
            ? origin
            : undefined,
        externalRef: current.externalPlatform && (origin === "airbnb" || origin === "booking")
          ? current.externalRef
          : undefined,
        updatedAt: new Date(),
      });
      storage.reservationsById.set(updated.id, updated);
      return updated;
    },
    updateInvoiceRequest: async (
      reservationId,
      invoiceRequest,
      _actorUserId,
      payments
    ) => {
      const current = storage.reservationsById.get(reservationId);
      if (!current) throw new ReservationNotFoundError(reservationId);

      const updated: ReservationRecord = Object.freeze({
        ...current,
        invoiceRequest: invoiceRequest ?? undefined,
        updatedAt: new Date(),
      });
      storage.reservationsById.set(updated.id, updated);
      if (payments) {
        applyPaymentAction(
          updated,
          payments.paymentAction,
          payments.pendingPayAtPropertyPaymentId
        );
      }
      return updated;
    },
  });
}

/** Shared only by the explicit mock composition across Route Handler/page bundles. */
export function createCanonicalMockReservationRepository() {
  return createMockReservationRepository(
    getCanonicalReservationStorage(),
    getCanonicalMockCouponLedger()
  );
}

export { assertConfirmedTransition, paymentReference };
