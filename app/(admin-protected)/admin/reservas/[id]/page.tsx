import { notFound } from "next/navigation";

import { createDatabaseBoundary } from "@/infrastructure/database/server";
import { createProductionDatabase } from "@/infrastructure/database/client";
import { getAdminReservationDetail } from "@/infrastructure/database/admin-reservation-source";
import { transitionAdminReservation } from "@/features/admin/reservation-actions";
import { ReservationTransitionControls } from "@/features/admin/reservation-transition-controls";
import { editAdminReservationStayAction } from "@/features/admin/edit-reservation-stay-action";
import { EditReservationStayForm } from "@/features/admin/edit-reservation-stay-form";
import { createDrizzleChannelConnectionRepository } from "@/infrastructure/database/channel-connections-repository";
import { collectPayAtPropertyAdminAction } from "@/features/admin/pay-at-property-admin-collect-action";
import { refundFintocPaymentAction } from "@/features/admin/fintoc-refund-action";
import { markPaymentPaidAdminAction } from "@/features/admin/mark-payment-paid-action";
import { PayAtPropertyCollectionForm } from "@/features/payments/pay-at-property-collection-form";
import { FintocRefundForm } from "@/features/payments/fintoc-refund-form";
import { MarkPaymentPaidForm } from "@/features/payments/mark-payment-paid-form";
import { AdminBackLink } from "@/features/admin/admin-back-link";
import { editReservationGuestContactAction } from "@/features/admin/edit-reservation-guest-contact-action";
import { EditReservationGuestContactForm } from "@/features/admin/edit-reservation-guest-contact-form";
import { editReservationInvoiceAction } from "@/features/admin/edit-reservation-invoice-action";
import { EditReservationInvoiceForm } from "@/features/admin/edit-reservation-invoice-form";
import {
  INVOICE_VAT_PERCENT,
  invoiceAmountsOf,
} from "@/features/reservations/invoice-amounts";
import { editAdminReservationNightlyRatesAction } from "@/features/admin/edit-reservation-nightly-rates-action";
import { EditReservationNightlyRatesForm } from "@/features/admin/edit-reservation-nightly-rates-form";
import { editAdminReservationOriginAction } from "@/features/admin/edit-reservation-origin-action";
import { EditReservationOriginForm } from "@/features/admin/edit-reservation-origin-form";
import { allowsManualNightlyRate } from "@/features/reservations";
import { discountWithinTotalClp } from "@/features/coupons/coupon";
import { ReservationCouponCard } from "@/features/admin/reservation-coupon";
import { requireAdministrator } from "@/infrastructure/auth/authorization";

export const dynamic = "force-dynamic";

const currency = new Intl.NumberFormat("es-CL", {
  currency: "CLP",
  maximumFractionDigits: 0,
  style: "currency",
});

const statusLabels = {
  cancelled: "Cancelada",
  completed: "Completada",
  confirmed: "Confirmada",
  no_show: "No se presentó",
} as const;

const originLabels = {
  admin: "Administración",
  airbnb: "Airbnb",
  booking: "Booking",
  phone: "Teléfono",
  website: "Sitio web",
  whatsapp: "WhatsApp",
} as const;

const channelLabels = { airbnb: "Airbnb", booking: "Booking" } as const;

const paymentProviderLabels: Record<string, string> = {
  fintoc: "Transferencia bancaria (Fintoc)",
  mercado_pago: "Tarjeta (Mercado Pago)",
  pay_at_property: "Pago al llegar",
};

function paymentProviderLabel(provider: string) {
  return paymentProviderLabels[provider] ?? provider;
}

const paymentStatusLabels: Record<string, string> = {
  approved: "aprobado",
  cancelled: "cancelado",
  charged_back: "contracargo",
  pending: "pendiente",
  refunded: "reembolsado",
  rejected: "rechazado",
  requires_action: "requiere acción",
};

function paymentStatusLabel(status: string) {
  return paymentStatusLabels[status] ?? status;
}

const originChipClasses = {
  admin: "bg-muted text-[var(--admin-neutral)]",
  airbnb: "bg-red-100 text-red-700",
  booking: "bg-blue-100 text-blue-700",
  phone: "bg-muted text-[var(--admin-neutral)]",
  website: "bg-purple-100 text-purple-700",
  whatsapp: "bg-muted text-[var(--admin-neutral)]",
} as const;

export default async function ReservationDetail({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  await requireAdministrator();
  const { id } = await params;
  const boundary = createDatabaseBoundary();
  if (boundary.context !== "production") {
    return <p role="status">Reserva no disponible.</p>;
  }
  const db = createProductionDatabase(boundary);
  const reservation = await getAdminReservationDetail(db, id);
  if (!reservation) notFound();

  const hasUnresolvedPayment =
    (reservation.status === "cancelled" ||
      reservation.status === "no_show") &&
    reservation.payments.some(
      (payment) =>
        payment.status === "approved" &&
        payment.refundedAmountClp < payment.amountClp
    );

  const approvedPaymentsClp = reservation.payments
    .filter((payment) => payment.status === "approved")
    .reduce((total, payment) => total + payment.amountClp, 0);
  // The reservation total is net; IVA is billed on top when it requires an
  // invoice, so what the guest owes is what payments are compared against.
  const invoiceAmounts = reservation.invoiceRequest
    ? invoiceAmountsOf(reservation.totalClp)
    : null;
  const overpaymentClp = Math.max(
    approvedPaymentsClp -
      (invoiceAmounts?.totalClp ?? reservation.totalClp),
    0
  );
  const couponDiscountClp = discountWithinTotalClp(
    reservation.items,
    reservation.totalClp
  );
  // Two separate questions that used to share one condition. Whether the
  // reservation admits a hand-set nightly value now includes `whatsapp`;
  // whether there is an external platform the property has to keep in sync
  // by hand does not, because WhatsApp is not one.
  const allowsManualRate = allowsManualNightlyRate(reservation.origin);
  const isExternalPlatformOrigin =
    reservation.origin === "airbnb" || reservation.origin === "booking";

  // Rooms with an active channel connection: moving a stay into a room
  // outside this set silently changes how it syncs with Airbnb and Booking,
  // so the edit form warns about it before confirming.
  const channelConnectedRoomIds = Object.freeze([
    ...new Set(
      (
        await createDrizzleChannelConnectionRepository(db).listActive()
      ).map((connection) => connection.roomId)
    ),
  ]);

  return (
    <section className="space-y-5">
      <AdminBackLink fallbackHref="/admin/reservas" label="Volver a reservas" />
      <header>
        <h1 className="font-heading text-title">
          {reservation.guest.firstName} {reservation.guest.lastName}
        </h1>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>{reservation.publicId}</span>
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${originChipClasses[reservation.origin]}`}
          >
            {originLabels[reservation.origin]}
          </span>
        </p>
        <p className="mt-1 font-semibold">
          {statusLabels[reservation.status]}
        </p>
      </header>

      {hasUnresolvedPayment ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive bg-[var(--admin-reservation-cancelled-background)] p-3 text-sm text-destructive"
        >
          Esta reserva está{" "}
          {reservation.status === "no_show" ? "marcada como no presentada" : "cancelada"}{" "}
          pero tiene un pago aprobado sin reembolsar. Requiere resolución
          financiera manual.
        </p>
      ) : null}

      {overpaymentClp > 0 ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive bg-[var(--admin-reservation-cancelled-background)] p-3 text-sm text-destructive"
        >
          Esta reserva tiene un sobrepago de {currency.format(overpaymentClp)}{" "}
          tras una modificación de la reserva. Requiere resolución financiera
          manual; no se genera una devolución automática.
        </p>
      ) : null}

      <ReservationCouponCard
        coupon={reservation.coupon}
        discountClp={couponDiscountClp}
      />

      <section aria-labelledby="guest-heading" className="rounded-xl border border-border bg-card p-4">
        <h2 id="guest-heading" className="font-heading text-lg">
          Huésped
        </h2>
        {reservation.externalPlatform ? (
          <p className="mt-1 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Datos provisionales generados automáticamente — esta reserva
            llegó por sincronización con {channelLabels[reservation.externalPlatform]}.
            Puedes completarlos con los datos reales del huésped a
            continuación.
          </p>
        ) : null}
        <div className="mt-2">
          <EditReservationGuestContactForm
            action={editReservationGuestContactAction}
            company={reservation.guest.company ?? undefined}
            email={reservation.guest.email}
            firstName={reservation.guest.firstName}
            lastName={reservation.guest.lastName}
            phone={reservation.guest.phone}
            reservationId={reservation.id}
            rut={reservation.guest.rut ?? undefined}
          />
        </div>
      </section>

      <section aria-labelledby="items-heading" className="rounded-xl border border-border bg-card p-4">
        <h2 id="items-heading" className="font-heading text-lg">
          Habitaciones
        </h2>
        <p className="text-sm text-muted-foreground">
          {reservation.checkIn} a {reservation.checkOut}
        </p>
        <ul className="mt-2 space-y-2">
          {reservation.items.map((item) => (
            <li
              key={item.roomId}
              className="flex items-center justify-between border-b border-[#f2f3f7] pb-2 last:border-0"
            >
              <span>
                {item.roomName} · {item.nights} noches ·{" "}
                {currency.format(item.nightlyPriceClp)} por noche
                {item.nightlyPriceManual ? (
                  <span
                    className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-foreground"
                    data-testid={`manual-rate-${item.roomId}`}
                  >
                    Valor fijado a mano
                  </span>
                ) : null}
              </span>
              <span className="font-semibold">
                {currency.format(item.subtotalClp)}
              </span>
            </li>
          ))}
        </ul>
        {couponDiscountClp > 0 ? (
          <p className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <span>Descuento de cupón</span>
            <span>-{currency.format(couponDiscountClp)}</span>
          </p>
        ) : null}
        <p className="mt-3 flex items-center justify-between text-lg font-bold">
          <span>{invoiceAmounts ? "Total neto" : "Total"}</span>
          <span>{currency.format(reservation.totalClp)}</span>
        </p>
        {invoiceAmounts ? (
          <dl className="mt-1 space-y-1">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <dt>IVA ({INVOICE_VAT_PERCENT} %)</dt>
              <dd>{currency.format(invoiceAmounts.vatClp)}</dd>
            </div>
            <div className="flex items-center justify-between text-lg font-bold">
              <dt>Total con factura</dt>
              <dd>{currency.format(invoiceAmounts.totalClp)}</dd>
            </div>
          </dl>
        ) : null}
        {isExternalPlatformOrigin ? (
          <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Editar la estadía de esta reserva no se refleja en{" "}
            {originLabels[reservation.origin]}: la plataforma externa no se
            entera del cambio.
          </p>
        ) : null}
        <div className="mt-4">
          <EditReservationStayForm
            action={editAdminReservationStayAction}
            channelConnectedRoomIds={channelConnectedRoomIds}
            checkIn={reservation.checkIn}
            checkOut={reservation.checkOut}
            currentRooms={reservation.items.map((item) => ({
              guestCount: item.guestCount,
              roomId: item.roomId,
            }))}
            {...(isExternalPlatformOrigin
              ? { externalChannelLabel: originLabels[reservation.origin] }
              : {})}
            reservationId={reservation.id}
          />
        </div>
        <div className="mt-4 space-y-4">
          {allowsManualRate ? (
            <EditReservationNightlyRatesForm
              action={editAdminReservationNightlyRatesAction}
              reservationId={reservation.id}
              rooms={reservation.items.map((item) => ({
                nightlyPriceClp: item.nightlyPriceClp,
                nightlyPriceManual: item.nightlyPriceManual,
                nights: item.nights,
                roomId: item.roomId,
                roomName: item.roomName,
              }))}
            />
          ) : null}
          <EditReservationOriginForm
            action={editAdminReservationOriginAction}
            currentOrigin={reservation.origin}
            hasManualNightlyRate={reservation.items.some(
              (item) => item.nightlyPriceManual
            )}
            reservationId={reservation.id}
          />
        </div>
      </section>

      {reservation.guestComment ? (
        <section aria-labelledby="comment-heading" className="rounded-xl border border-border bg-card p-4">
          <h2 id="comment-heading" className="font-heading text-lg">
            Comentario del huésped
          </h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
            {reservation.guestComment}
          </p>
        </section>
      ) : null}

      <section aria-labelledby="invoice-heading" className="rounded-xl border border-border bg-card p-4">
        <h2 id="invoice-heading" className="font-heading text-lg">
          Facturación
        </h2>
        <div className="mt-2">
          <EditReservationInvoiceForm
            action={editReservationInvoiceAction}
            invoice={reservation.invoiceRequest}
            netClp={reservation.totalClp}
            reservationId={reservation.id}
          />
        </div>
      </section>

      <section aria-labelledby="payments-heading" className="rounded-xl border border-border bg-card p-4">
        <h2 id="payments-heading" className="font-heading text-lg">
          Pago(s)
        </h2>
        {reservation.payments.length === 0 ? (
          <p role="status" className="text-sm text-muted-foreground">
            No hay pagos registrados.
          </p>
        ) : (
          <ul className="mt-2 space-y-3">
            {reservation.payments.map((payment) => (
              <li key={payment.id} className="border-b border-[#f2f3f7] pb-3 last:border-0">
                <p className="flex items-center justify-between">
                  <span className="font-semibold">
                    {paymentProviderLabel(payment.provider)}
                  </span>
                  <span>{currency.format(payment.amountClp)}</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Estado: {paymentStatusLabel(payment.status)}
                  {payment.refundedAmountClp > 0
                    ? ` · Reembolsado: ${currency.format(payment.refundedAmountClp)}`
                    : ""}
                </p>
                {payment.provider === "pay_at_property" &&
                payment.status === "pending" ? (
                  <PayAtPropertyCollectionForm
                    action={collectPayAtPropertyAdminAction}
                    reservationId={reservation.id}
                    totalClp={payment.amountClp}
                  />
                ) : null}
                {payment.provider === "fintoc" &&
                payment.status === "approved" ? (
                  <FintocRefundForm
                    action={refundFintocPaymentAction}
                    paymentId={payment.id}
                    remainingClp={
                      payment.amountClp - payment.refundedAmountClp
                    }
                  />
                ) : null}
                {payment.provider !== "pay_at_property" &&
                payment.status === "pending" ? (
                  <MarkPaymentPaidForm
                    action={markPaymentPaidAdminAction}
                    paymentId={payment.id}
                    reservationId={reservation.id}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {reservation.channelSyncTasks.length > 0 ? (
        <section aria-labelledby="channel-sync-heading" className="rounded-xl border border-border bg-card p-4">
          <h2 id="channel-sync-heading" className="font-heading text-lg">
            Sincronización de canales
          </h2>
          <ul className="mt-2 space-y-1 text-sm">
            {reservation.channelSyncTasks.map((task) => (
              <li key={task.channel}>
                {channelLabels[task.channel]}:{" "}
                {task.status === "completed" ? "Completado" : "Pendiente"}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {reservation.auditEvents.length > 0 ? (
        <section aria-labelledby="audit-heading" className="rounded-xl border border-border bg-card p-4">
          <h2 id="audit-heading" className="font-heading text-lg">
            Auditoría
          </h2>
          <ul className="mt-2 space-y-2 text-sm">
            {reservation.auditEvents.map((event, index) => (
              <li key={index} className="text-muted-foreground">
                {event.occurredAt.toLocaleString("es-CL")} · {event.action}
                {event.actorUserId ? ` · ${event.actorUserId}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {reservation.status === "confirmed" ? (
        <ReservationTransitionControls
          action={transitionAdminReservation}
          id={id}
        />
      ) : null}
    </section>
  );
}
