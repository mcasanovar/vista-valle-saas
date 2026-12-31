import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () => uuid("id").defaultRandom().primaryKey();
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

export const reservationStatusEnum = pgEnum("reservation_status", [
  "confirmed",
  "cancelled",
  "completed",
  "no_show",
]);
export const reservationOriginEnum = pgEnum("reservation_origin", [
  "website",
  "airbnb",
  "booking",
  "phone",
  "whatsapp",
  "admin",
]);
export const paymentModeEnum = pgEnum("payment_mode", [
  "pay_now",
  "pay_at_property",
]);
export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
  "requires_action",
  "charged_back",
]);
export const channelEnum = pgEnum("channel", ["airbnb", "booking"]);
export const channelTaskStatusEnum = pgEnum("channel_task_status", [
  "pending",
  "completed",
]);
export const channelPaymentBehaviorEnum = pgEnum("channel_payment_behavior", [
  "auto_approved",
  "pay_at_property",
]);
export const channelConnectionPollStatusEnum = pgEnum(
  "channel_connection_poll_status",
  ["ok", "error"]
);
export const notificationStatusEnum = pgEnum("notification_status", [
  "pending",
  "processing",
  "retrying",
  "delivered",
  "failed",
]);
export const companyQuotationStatusEnum = pgEnum("company_quotation_status", [
  "accepted",
  "delivery_failed",
  "delivered",
]);
export const assistantInteractionStatusEnum = pgEnum(
  "assistant_interaction_status",
  ["proposed", "confirmed", "cancelled", "failed", "expired"]
);
export const assistantMessageRoleEnum = pgEnum("assistant_message_role", [
  "user",
  "assistant",
]);
/** Only `channel_sync_conflict` is written today; new values are additive as future alert-events (e.g. an OTA feed going stale) get built. */
export const operationalAlertKindEnum = pgEnum("operational_alert_kind", [
  "channel_sync_conflict",
  "payment_chargeback",
]);

export const couponDiscountTypeEnum = pgEnum("coupon_discount_type", [
  "percent",
  "amount",
]);
export const cashFlowCategoryEnum = pgEnum("cash_flow_category", [
  "variable",
  "fixed",
  "financial",
]);

export const rooms = pgTable(
  "rooms",
  {
    id: id(),
    slug: varchar("slug", { length: 160 }),
    name: varchar("name", { length: 200 }),
    description: text("description"),
    capacity: integer("capacity"),
    bedCount: integer("bed_count"),
    bedConfiguration: varchar("bed_configuration", { length: 200 }),
    bathroomDescription: varchar("bathroom_description", { length: 200 }),
    baseNightlyPriceClp: integer("base_nightly_price_clp"),
    active: boolean("active").default(false).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("rooms_slug_unique").on(table.slug),
    check(
      "rooms_capacity_positive",
      sql`${table.capacity} IS NULL OR ${table.capacity} > 0`
    ),
    check(
      "rooms_bed_count_positive",
      sql`${table.bedCount} IS NULL OR ${table.bedCount} > 0`
    ),
    check(
      "rooms_nightly_price_positive",
      sql`${table.baseNightlyPriceClp} IS NULL OR ${table.baseNightlyPriceClp} > 0`
    ),
    check(
      "rooms_active_complete",
      sql`${table.active} = false OR (${table.slug} IS NOT NULL AND ${table.name} IS NOT NULL AND ${table.capacity} IS NOT NULL AND ${table.bedCount} IS NOT NULL AND ${table.baseNightlyPriceClp} IS NOT NULL)`
    ),
  ]
);

export const roomOccupancyPrices = pgTable(
  "room_occupancy_prices",
  {
    id: id(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    occupancy: integer("occupancy").notNull(),
    priceClp: integer("price_clp").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("room_occupancy_prices_room_occupancy_unique").on(
      table.roomId,
      table.occupancy
    ),
    check(
      "room_occupancy_prices_occupancy_positive",
      sql`${table.occupancy} > 0`
    ),
    check(
      "room_occupancy_prices_price_positive",
      sql`${table.priceClp} > 0`
    ),
  ]
);

export const roomImages = pgTable(
  "room_images",
  {
    id: id(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    storagePath: text("storage_path").notNull(),
    altText: text("alt_text"),
    position: integer("position").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("room_images_room_position_unique").on(
      table.roomId,
      table.position
    ),
    check("room_images_position_non_negative", sql`${table.position} >= 0`),
  ]
);

export const amenities = pgTable(
  "amenities",
  {
    id: id(),
    slug: varchar("slug", { length: 120 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("amenities_slug_unique").on(table.slug)]
);

export const roomAmenities = pgTable(
  "room_amenities",
  {
    id: id(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    amenityId: uuid("amenity_id")
      .notNull()
      .references(() => amenities.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("room_amenities_room_amenity_unique").on(
      table.roomId,
      table.amenityId
    ),
  ]
);

export const guests = pgTable("guests", {
  id: id(),
  firstName: varchar("first_name", { length: 160 }).notNull(),
  lastName: varchar("last_name", { length: 160 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  phone: varchar("phone", { length: 80 }).notNull(),
  rut: varchar("rut", { length: 32 }),
  company: varchar("company", { length: 200 }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const reservations = pgTable(
  "reservations",
  {
    id: id(),
    publicId: varchar("public_id", { length: 80 }).notNull(),
    guestId: uuid("guest_id")
      .notNull()
      .references(() => guests.id, { onDelete: "restrict" }),
    checkIn: date("check_in", { mode: "string" }).notNull(),
    checkOut: date("check_out", { mode: "string" }).notNull(),
    totalClp: integer("total_clp").notNull(),
    origin: reservationOriginEnum("origin").notNull(),
    paymentMode: paymentModeEnum("payment_mode").notNull(),
    status: reservationStatusEnum("status").notNull(),
    guestComment: text("guest_comment"),
    /** Set only for a reservation created from an inbound channel-sync event (see `channel_connections`); identifies the source event so a later poll recognizes it instead of duplicating the reservation. */
    externalPlatform: channelEnum("external_platform"),
    externalRef: varchar("external_ref", { length: 200 }),
    invoiceRequested: boolean("invoice_requested").default(false).notNull(),
    invoiceName: varchar("invoice_name", { length: 200 }),
    invoiceRut: varchar("invoice_rut", { length: 32 }),
    invoicePhone: varchar("invoice_phone", { length: 80 }),
    invoiceBusinessActivity: varchar("invoice_business_activity", {
      length: 200,
    }),
    invoiceEmail: varchar("invoice_email", { length: 320 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("reservations_public_id_unique").on(table.publicId),
    index("reservations_check_in_check_out_idx").on(
      table.checkIn,
      table.checkOut
    ),
    /** NULLs never collide in Postgres, so manual/website reservations (both columns NULL) are unaffected; only two rows sharing the same real (platform, ref) pair collide. */
    uniqueIndex("reservations_external_platform_ref_unique").on(
      table.externalPlatform,
      table.externalRef
    ),
    check(
      "reservations_interval_valid",
      sql`${table.checkOut} > ${table.checkIn}`
    ),
    check("reservations_total_non_negative", sql`${table.totalClp} >= 0`),
    check(
      "reservations_invoice_request_complete",
      sql`${table.invoiceRequested} = false OR (${table.invoiceName} IS NOT NULL AND ${table.invoiceRut} IS NOT NULL AND ${table.invoicePhone} IS NOT NULL AND ${table.invoiceBusinessActivity} IS NOT NULL AND ${table.invoiceEmail} IS NOT NULL)`
    ),
    check(
      "reservations_external_ref_consistent",
      sql`(${table.externalPlatform} IS NULL) = (${table.externalRef} IS NULL)`
    ),
  ]
);

export const reservationItems = pgTable(
  "reservation_items",
  {
    id: id(),
    reservationId: uuid("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "restrict" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    nights: integer("nights").notNull(),
    guestCount: integer("guest_count").default(1).notNull(),
    nightlyPriceClp: integer("nightly_price_clp").notNull(),
    /**
     * Provenance of `nightly_price_clp`, never an amount itself: `true`
     * means an administrator fixed the value by hand for an external-channel
     * reservation, `false` that it was resolved from the room's occupancy
     * rate. `nightly_price_clp` stays the effective nightly value in both
     * cases, so every reader of the amount remains correct without
     * consulting this column (`reservation-rate-and-channel-editing`
     * design.md decision 1). Its only consumer is the stay-edit
     * recalculation, which keeps a manual value instead of re-resolving the
     * room's current rate.
     */
    nightlyPriceManual: boolean("nightly_price_manual")
      .default(false)
      .notNull(),
    chargesClp: integer("charges_clp").default(0).notNull(),
    subtotalClp: integer("subtotal_clp").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("reservation_items_reservation_room_unique").on(
      table.reservationId,
      table.roomId
    ),
    index("reservation_items_room_reservation_idx").on(
      table.roomId,
      table.reservationId
    ),
    check("reservation_items_nights_positive", sql`${table.nights} > 0`),
    check(
      "reservation_items_guest_count_positive",
      sql`${table.guestCount} > 0`
    ),
    check(
      "reservation_items_nightly_price_positive",
      sql`${table.nightlyPriceClp} > 0`
    ),
    check(
      "reservation_items_charges_non_negative",
      sql`${table.chargesClp} >= 0`
    ),
    check(
      "reservation_items_subtotal_non_negative",
      sql`${table.subtotalClp} >= 0`
    ),
  ]
);

export const reservationHolds = pgTable(
  "reservation_holds",
  {
    id: id(),
    guestId: uuid("guest_id")
      .notNull()
      .references(() => guests.id, { onDelete: "restrict" }),
    checkIn: date("check_in", { mode: "string" }).notNull(),
    checkOut: date("check_out", { mode: "string" }).notNull(),
    totalClp: integer("total_clp").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("reservation_holds_interval_expiry_idx").on(
      table.checkIn,
      table.checkOut,
      table.expiresAt
    ),
    check(
      "reservation_holds_interval_valid",
      sql`${table.checkOut} > ${table.checkIn}`
    ),
    check("reservation_holds_total_non_negative", sql`${table.totalClp} >= 0`),
  ]
);

/**
 * One row per room in a multi-room hold (mirrors `reservationItems`).
 * `holdId` cascades on delete (unlike `reservationItems.reservationId`,
 * which restricts) because a hold is a short-lived, non-authoritative
 * entity: deleting it (consumed into a reservation, or released on
 * payment failure/expiry) must always take its items with it.
 */
export const reservationHoldItems = pgTable(
  "reservation_hold_items",
  {
    id: id(),
    holdId: uuid("hold_id")
      .notNull()
      .references(() => reservationHolds.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    nights: integer("nights").notNull(),
    guestCount: integer("guest_count").default(1).notNull(),
    nightlyPriceClp: integer("nightly_price_clp").notNull(),
    chargesClp: integer("charges_clp").default(0).notNull(),
    subtotalClp: integer("subtotal_clp").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("reservation_hold_items_hold_room_unique").on(
      table.holdId,
      table.roomId
    ),
    index("reservation_hold_items_room_hold_idx").on(
      table.roomId,
      table.holdId
    ),
    check("reservation_hold_items_nights_positive", sql`${table.nights} > 0`),
    check(
      "reservation_hold_items_guest_count_positive",
      sql`${table.guestCount} > 0`
    ),
    check(
      "reservation_hold_items_nightly_price_positive",
      sql`${table.nightlyPriceClp} > 0`
    ),
    check(
      "reservation_hold_items_charges_non_negative",
      sql`${table.chargesClp} >= 0`
    ),
    check(
      "reservation_hold_items_subtotal_non_negative",
      sql`${table.subtotalClp} >= 0`
    ),
  ]
);

export const roomBlocks = pgTable(
  "room_blocks",
  {
    id: id(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    checkIn: date("check_in", { mode: "string" }).notNull(),
    checkOut: date("check_out", { mode: "string" }).notNull(),
    reason: text("reason").notNull(),
    createdByUserId: uuid("created_by_user_id").notNull(),
    removedByUserId: uuid("removed_by_user_id"),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    assistantInteractionId: uuid("assistant_interaction_id").references(
      () => assistantInteractions.id,
      { onDelete: "restrict" }
    ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("room_blocks_room_interval_idx").on(
      table.roomId,
      table.checkIn,
      table.checkOut
    ),
    check(
      "room_blocks_interval_valid",
      sql`${table.checkOut} > ${table.checkIn}`
    ),
    check(
      "room_blocks_removal_consistent",
      sql`(${table.removedAt} IS NULL) = (${table.removedByUserId} IS NULL)`
    ),
  ]
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    reservationId: uuid("reservation_id").references(() => reservations.id, {
      onDelete: "restrict",
    }),
    holdId: uuid("hold_id").references(() => reservationHolds.id, {
      onDelete: "restrict",
    }),
    provider: varchar("provider", { length: 80 }).notNull(),
    providerPaymentId: varchar("provider_payment_id", { length: 200 }),
    externalReference: varchar("external_reference", { length: 200 }).notNull(),
    amountClp: integer("amount_clp").notNull(),
    currency: varchar("currency", { length: 3 }).default("CLP").notNull(),
    mode: paymentModeEnum("mode").notNull(),
    paymentMethod: varchar("payment_method", { length: 80 }),
    status: paymentStatusEnum("status").notNull(),
    /** Cumulative amount refunded so far; only reaches `amountClp` on a full refund (see `payments.status = 'refunded'`). */
    refundedAmountClp: integer("refunded_amount_clp").default(0).notNull(),
    recordedByUserId: uuid("recorded_by_user_id"),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("payments_provider_payment_unique").on(
      table.provider,
      table.providerPaymentId
    ),
    index("payments_reservation_status_idx").on(
      table.reservationId,
      table.status
    ),
    /**
     * At most one open pending pay-at-property balance per reservation, so a
     * date edit (`reservation-date-editing`, design.md decision 3) always
     * has a single row to update or cancel instead of risking a duplicate
     * charge for the same debt.
     */
    uniqueIndex("payments_reservation_pending_pay_at_property_unique")
      .on(table.reservationId, table.provider)
      .where(
        sql`${table.status} = 'pending' AND ${table.provider} = 'pay_at_property'`
      ),
    // Zero is a real amount: a coupon can cover a whole reservation, and
    // registering that $0 payment is what marks the coupon as used.
    check("payments_amount_non_negative", sql`${table.amountClp} >= 0`),
    check(
      "payments_reference_target",
      sql`(${table.reservationId} IS NOT NULL) OR (${table.holdId} IS NOT NULL)`
    ),
  ]
);

export const paymentEvents = pgTable(
  "payment_events",
  {
    id: id(),
    paymentId: uuid("payment_id").references(() => payments.id, {
      onDelete: "restrict",
    }),
    provider: varchar("provider", { length: 80 }).notNull(),
    providerEventId: varchar("provider_event_id", { length: 200 }).notNull(),
    eventType: varchar("event_type", { length: 160 }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    payload: jsonb("payload").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("payment_events_provider_event_unique").on(
      table.provider,
      table.providerEventId
    ),
    index("payment_events_payment_occurred_idx").on(
      table.paymentId,
      table.occurredAt
    ),
  ]
);

export const channelSyncTasks = pgTable(
  "channel_sync_tasks",
  {
    id: id(),
    reservationId: uuid("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "restrict" }),
    channel: channelEnum("channel").notNull(),
    status: channelTaskStatusEnum("status").default("pending").notNull(),
    completedByUserId: uuid("completed_by_user_id"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("channel_sync_tasks_reservation_channel_unique").on(
      table.reservationId,
      table.channel
    ),
    index("channel_sync_tasks_status_idx").on(table.status, table.createdAt),
    check(
      "channel_sync_tasks_completion_consistent",
      sql`(${table.completedAt} IS NULL) = (${table.completedByUserId} IS NULL)`
    ),
  ]
);

export const channelConnections = pgTable(
  "channel_connections",
  {
    id: id(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    platform: channelEnum("platform").notNull(),
    paymentBehavior: channelPaymentBehaviorEnum("payment_behavior").notNull(),
    /** URL/credential to poll for inbound events. Never re-served to the browser once set (see `channel-calendar-sync` spec: "write-only after saving"); only presence is exposed. */
    inboundFeedUrl: text("inbound_feed_url"),
    /** Unguessable token identifying this connection's outbound `.ics` URL; regenerating it invalidates the previous link. */
    outboundToken: varchar("outbound_token", { length: 64 }).notNull(),
    enabled: boolean("enabled").default(false).notNull(),
    lastPolledAt: timestamp("last_polled_at", { withTimezone: true }),
    lastPollStatus: channelConnectionPollStatusEnum("last_poll_status"),
    lastPollEventCount: integer("last_poll_event_count"),
    lastPollError: text("last_poll_error"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("channel_connections_room_platform_unique").on(
      table.roomId,
      table.platform
    ),
    uniqueIndex("channel_connections_outbound_token_unique").on(
      table.outboundToken
    ),
    check(
      "channel_connections_poll_result_consistent",
      sql`${table.lastPolledAt} IS NULL OR ${table.lastPollStatus} IS NOT NULL`
    ),
  ]
);

/**
 * One row per platform (Airbnb, Booking), independent of `channel_connections.enabled`
 * (design.md decision 2 of "allow-full-reservation-editing-and-ota-sync-toggle"):
 * pausing a platform here stops its inbound polling and outbound feed for
 * every connection of that platform without touching each connection's own
 * `enabled` value, so reactivating restores exactly what was configured
 * before the pause.
 */
export const channelPlatformPauses = pgTable("channel_platform_pauses", {
  platform: channelEnum("platform").primaryKey(),
  paused: boolean("paused").default(false).notNull(),
  updatedAt: updatedAt(),
});

export const auditEvents = pgTable("audit_events", {
  id: id(),
  actorUserId: uuid("actor_user_id"),
  action: varchar("action", { length: 160 }).notNull(),
  entityType: varchar("entity_type", { length: 120 }).notNull(),
  /** Nullable for `entityType: "admin_session"` (harden-admin-authentication,
   * task 5.5): a failed login before identity verification has no entity to
   * attribute the row to yet. Every other entity type still always sets it. */
  entityId: uuid("entity_id"),
  before: jsonb("before"),
  after: jsonb("after"),
  occurredAt: timestamp("occurred_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const notificationOutbox = pgTable(
  "notification_outbox",
  {
    id: id(),
    quotationId: uuid("quotation_id").references(() => companyQuotations.id, {
      onDelete: "restrict",
    }),
    reservationId: uuid("reservation_id").references(() => reservations.id, {
      onDelete: "restrict",
    }),
    type: varchar("type", { length: 120 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 200 }).notNull(),
    recipient: varchar("recipient", { length: 320 }).notNull(),
    payload: jsonb("payload").notNull(),
    status: notificationStatusEnum("status").default("pending").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    lastError: text("last_error"),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("notification_outbox_idempotency_key_unique").on(
      table.idempotencyKey
    ),
    index("notification_outbox_status_created_idx").on(
      table.status,
      table.createdAt
    ),
    index("notification_outbox_quotation_idx").on(table.quotationId),
    check(
      "notification_outbox_attempts_non_negative",
      sql`${table.attempts} >= 0`
    ),
  ]
);

export const companyQuotations = pgTable(
  "company_quotations",
  {
    id: id(),
    idempotencyKey: varchar("idempotency_key", { length: 200 }).notNull(),
    company: varchar("company", { length: 200 }).notNull(),
    contact: varchar("contact", { length: 200 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    phone: varchar("phone", { length: 80 }).notNull(),
    requireParking: boolean("require_parking").notNull().default(false),
    message: text("message").notNull(),
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    guestCount: integer("guest_count").notNull(),
    capacity: integer("capacity").notNull(),
    nights: integer("nights").notNull(),
    breakfastRequested: boolean("breakfast_requested").notNull().default(false),
    breakfastQuantity: integer("breakfast_quantity"),
    breakfastUnitPriceClpSnapshot: integer("breakfast_unit_price_clp_snapshot"),
    breakfastSubtotalClp: integer("breakfast_subtotal_clp")
      .notNull()
      .default(0),
    totalClp: integer("total_clp").notNull(),
    status: companyQuotationStatusEnum("status").default("accepted").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("company_quotations_idempotency_key_unique").on(
      table.idempotencyKey
    ),
    index("company_quotations_created_idx").on(table.createdAt),
    check(
      "company_quotations_guest_count_positive",
      sql`${table.guestCount} > 0`
    ),
    check("company_quotations_capacity_positive", sql`${table.capacity} > 0`),
    check("company_quotations_nights_positive", sql`${table.nights} > 0`),
    check("company_quotations_total_non_negative", sql`${table.totalClp} >= 0`),
    check(
      "company_quotations_breakfast_detail_when_requested",
      sql`(NOT ${table.breakfastRequested}) OR (${table.breakfastQuantity} > 0 AND ${table.breakfastUnitPriceClpSnapshot} >= 0 AND ${table.breakfastSubtotalClp} >= 0)`
    ),
  ]
);

export const companyQuotationBreakfastCatalog = pgTable(
  "company_quotation_breakfast_catalog",
  {
    id: id(),
    description: text("description").notNull(),
    unitPriceClp: integer("unit_price_clp").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      "company_quotation_breakfast_catalog_price_non_negative",
      sql`${table.unitPriceClp} >= 0`
    ),
  ]
);

export const paymentMethodSettings = pgTable("payment_method_settings", {
  id: id(),
  payAtPropertyEnabled: boolean("pay_at_property_enabled")
    .notNull()
    .default(true),
  payOnlineEnabled: boolean("pay_online_enabled").notNull().default(true),
  payByCardEnabled: boolean("pay_by_card_enabled").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const companyQuotationLines = pgTable(
  "company_quotation_lines",
  {
    id: id(),
    quotationId: uuid("quotation_id")
      .notNull()
      .references(() => companyQuotations.id, { onDelete: "cascade" }),
    roomSlug: varchar("room_slug", { length: 160 }).notNull(),
    roomNameSnapshot: varchar("room_name_snapshot", { length: 200 }).notNull(),
    capacitySnapshot: integer("capacity_snapshot").notNull(),
    nightlyPriceClpSnapshot: integer("nightly_price_clp_snapshot").notNull(),
    quantity: integer("quantity").notNull(),
    guestCount: integer("guest_count").notNull(),
    nights: integer("nights").notNull(),
    subtotalClp: integer("subtotal_clp").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("company_quotation_lines_quotation_idx").on(table.quotationId),
    check(
      "company_quotation_lines_capacity_positive",
      sql`${table.capacitySnapshot} > 0`
    ),
    check(
      "company_quotation_lines_price_positive",
      sql`${table.nightlyPriceClpSnapshot} > 0`
    ),
    check(
      "company_quotation_lines_quantity_positive",
      sql`${table.quantity} > 0`
    ),
    check(
      "company_quotation_lines_guest_count_within_capacity",
      sql`${table.guestCount} > 0 AND ${table.guestCount} <= ${table.capacitySnapshot} * ${table.quantity}`
    ),
    check("company_quotation_lines_nights_positive", sql`${table.nights} > 0`),
    check(
      "company_quotation_lines_subtotal_non_negative",
      sql`${table.subtotalClp} >= 0`
    ),
  ]
);

export const assistantInteractions = pgTable(
  "assistant_interactions",
  {
    id: id(),
    actorUserId: uuid("actor_user_id").notNull(),
    instruction: text("instruction").notNull(),
    interpretation: jsonb("interpretation"),
    corrections: jsonb("corrections"),
    status: assistantInteractionStatusEnum("status").notNull(),
    proposalToken: varchar("proposal_token", { length: 200 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    executedAt: timestamp("executed_at", { withTimezone: true }),
    result: jsonb("result"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("assistant_interactions_proposal_token_unique").on(
      table.proposalToken
    ),
    index("assistant_interactions_status_expiry_idx").on(
      table.status,
      table.expiresAt
    ),
  ]
);

/** One conversation between an administrator and the assistant (proposal.md "Página del asistente"). */
export const assistantThreads = pgTable(
  "assistant_threads",
  {
    id: id(),
    adminUserId: uuid("admin_user_id").notNull(),
    /** Derived from the first instruction; see design.md's open question on thread titles. */
    title: varchar("title", { length: 200 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("assistant_threads_admin_user_idx").on(
      table.adminUserId,
      table.createdAt
    ),
  ]
);

export const assistantMessages = pgTable(
  "assistant_messages",
  {
    id: id(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => assistantThreads.id, { onDelete: "cascade" }),
    role: assistantMessageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    /** Tool calls/results attached to this turn, for resuming a thread with full context. */
    toolActivity: jsonb("tool_activity"),
    createdAt: createdAt(),
  },
  (table) => [
    index("assistant_messages_thread_idx").on(
      table.threadId,
      table.createdAt
    ),
  ]
);

/**
 * A fact the administrator explicitly taught the assistant (proposal.md
 * "Memoria de preferencias"). Never written from inferred data — only ever
 * populated by the `registrar_hecho` tool on an explicit instruction.
 */
export const assistantMemoryFacts = pgTable(
  "assistant_memory_facts",
  {
    id: id(),
    adminUserId: uuid("admin_user_id").notNull(),
    fact: text("fact").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("assistant_memory_facts_admin_user_idx").on(table.adminUserId),
  ]
);

export const operationalAlerts = pgTable(
  "operational_alerts",
  {
    id: id(),
    kind: operationalAlertKindEnum("kind").notNull(),
    roomId: uuid("room_id").references(() => rooms.id, {
      onDelete: "restrict",
    }),
    reservationId: uuid("reservation_id").references(() => reservations.id, {
      onDelete: "restrict",
    }),
    message: text("message").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("operational_alerts_created_at_idx").on(table.createdAt)]
);

/**
 * Single-use discount coupons (`add-discount-coupons`). The status is derived:
 * `redeemed_at` means used, `reservation_id` or an unexpired `hold_id` means
 * taken, and otherwise it is free until `expires_on`. Deleting a hold frees
 * its coupon.
 */
export const coupons = pgTable(
  "coupons",
  {
    id: id(),
    code: varchar("code", { length: 20 }).notNull(),
    discountType: couponDiscountTypeEnum("discount_type").notNull(),
    discountValue: integer("discount_value").notNull(),
    expiresOn: date("expires_on", { mode: "string" }).notNull(),
    recipientName: varchar("recipient_name", { length: 80 }),
    createdByUserId: uuid("created_by_user_id").notNull(),
    reservationId: uuid("reservation_id").references(() => reservations.id, {
      onDelete: "restrict",
    }),
    holdId: uuid("hold_id").references(() => reservationHolds.id, {
      onDelete: "set null",
    }),
    /** Amount discounted from the hold, frozen when its checkout opened. */
    discountClp: integer("discount_clp"),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("coupons_code_unique").on(table.code),
    uniqueIndex("coupons_reservation_unique").on(table.reservationId),
    uniqueIndex("coupons_hold_unique").on(table.holdId),
    check("coupons_value_positive", sql`${table.discountValue} > 0`),
    check(
      "coupons_percent_within_range",
      sql`${table.discountType} <> 'percent' OR ${table.discountValue} <= 100`
    ),
    check(
      "coupons_redeemed_with_reservation",
      sql`${table.redeemedAt} IS NULL OR ${table.reservationId} IS NOT NULL`
    ),
  ]
);

/**
 * Which coupon each reservation was booked with. Kept even after the coupon is
 * released by a cancellation and used again elsewhere, so the order always
 * shows that it had a coupon. Coupon terms never change, so only the link is
 * stored.
 */
export const reservationCoupons = pgTable(
  "reservation_coupons",
  {
    id: id(),
    reservationId: uuid("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "restrict" }),
    couponId: uuid("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("reservation_coupons_reservation_unique").on(
      table.reservationId
    ),
  ]
);

/**
 * Expenses of the monthly cash flow (`add-admin-cash-flow`), entered by hand.
 * Months are stored as their first day. A variable or fixed expense counts for
 * one month; a financial one is a loan installment and counts from
 * `starts_month` until `ends_month`, or indefinitely while it is null.
 */
export const cashFlowExpenses = pgTable(
  "cash_flow_expenses",
  {
    id: id(),
    category: cashFlowCategoryEnum("category").notNull(),
    description: varchar("description", { length: 80 }).notNull(),
    amountClp: integer("amount_clp").notNull(),
    startsMonth: date("starts_month", { mode: "string" }).notNull(),
    endsMonth: date("ends_month", { mode: "string" }),
    /** Previous month's fixed expense it was copied from, so it is copied once. */
    copiedFromId: uuid("copied_from_id").references(
      (): AnyPgColumn => cashFlowExpenses.id,
      { onDelete: "set null" }
    ),
    createdByUserId: uuid("created_by_user_id").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("cash_flow_expenses_months_idx").on(
      table.startsMonth,
      table.endsMonth
    ),
    uniqueIndex("cash_flow_expenses_copy_unique").on(
      table.copiedFromId,
      table.startsMonth
    ),
    check("cash_flow_expenses_amount_positive", sql`${table.amountClp} > 0`),
    check(
      "cash_flow_expenses_first_day_of_month",
      sql`extract(day from ${table.startsMonth}) = 1 AND (${table.endsMonth} IS NULL OR extract(day from ${table.endsMonth}) = 1)`
    ),
    check(
      "cash_flow_expenses_months_valid",
      sql`${table.endsMonth} >= ${table.startsMonth}`
    ),
    check(
      "cash_flow_expenses_only_financial_repeats",
      sql`${table.category} = 'financial' OR (${table.endsMonth} IS NOT NULL AND ${table.endsMonth} = ${table.startsMonth})`
    ),
  ]
);

/**
 * IVA the administrator set by hand for a month of the cash flow, instead of
 * the calculated one. The month is the one it is paid in, stored as its first
 * day; without a row, the calculated amount applies.
 */
export const cashFlowVatAmounts = pgTable(
  "cash_flow_vat_amounts",
  {
    month: date("month", { mode: "string" }).primaryKey(),
    amountClp: integer("amount_clp").notNull(),
    updatedByUserId: uuid("updated_by_user_id").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      "cash_flow_vat_amounts_amount_non_negative",
      sql`${table.amountClp} >= 0`
    ),
    check(
      "cash_flow_vat_amounts_first_day_of_month",
      sql`extract(day from ${table.month}) = 1`
    ),
  ]
);

/**
 * Reservations whose money the cash flow counts in a later month than their
 * check-in (`carry-over-late-reservations`), because they arrived once that
 * month was closed. The month is stored as its first day; without a row, a
 * reservation counts in the month of its check-in.
 */
export const cashFlowCarryovers = pgTable(
  "cash_flow_carryovers",
  {
    reservationId: uuid("reservation_id")
      .primaryKey()
      .references(() => reservations.id, { onDelete: "restrict" }),
    month: date("month", { mode: "string" }).notNull(),
    createdByUserId: uuid("created_by_user_id").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("cash_flow_carryovers_month_idx").on(table.month),
    check(
      "cash_flow_carryovers_first_day_of_month",
      sql`extract(day from ${table.month}) = 1`
    ),
  ]
);
