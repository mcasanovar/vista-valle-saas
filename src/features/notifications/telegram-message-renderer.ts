import "server-only";

import { LODGING_TIME_ZONE } from "@/features/availability";
import {
  couponSummaryLine,
  discountWithinTotalClp,
  type AppliedCoupon,
} from "@/features/coupons/coupon";
import type { ReservationOrigin } from "@/features/reservations";

import {
  formatClp,
  formatLongDate,
  guestCountLabel,
} from "./email-template-renderer";
import type { CompanyQuotationEmailData } from "./email-templates";

/**
 * What the administrative Telegram alert reports about a new reservation.
 * It is read from trusted persistence by reservation id, like the email
 * data, and frozen pricing comes from the reservation's own lines: one
 * nightly value per room, never a per-date rate the reservation does not
 * store.
 */
export type NewReservationTelegramData = Readonly<{
  checkIn: string;
  checkOut: string;
  /** When the reservation was created; reported in the lodging's time zone. */
  createdAt: Date;
  /**
   * Optional for the same reason as `guestName` in the email data: a guest
   * row that can no longer be read must not stop the alert.
   */
  guestEmail?: string;
  guestName?: string;
  items: readonly Readonly<{
    chargesClp: number;
    guestCount: number;
    nightlyPriceClp: number;
    nights: number;
    roomName: string;
    subtotalClp: number;
  }>[];
  nights: number;
  origin: ReservationOrigin;
  publicId: string;
  /** Net total, coupon already discounted. */
  totalClp: number;
  /** Present when the reservation was booked with a discount coupon. */
  coupon?: AppliedCoupon;
  /** Present only when the reservation requires an invoice. */
  invoiceVatClp?: number;
}>;

const createdAtFormat = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "long",
  timeZone: LODGING_TIME_ZONE,
  year: "numeric",
});

function nightsLabel(nights: number) {
  return `${nights} ${nights === 1 ? "noche" : "noches"}`;
}

/**
 * "Cabaña Alerce, 2 personas: CLP 60.000 x 2 noches = CLP 120.000". A
 * line with an extra charge names it, so the arithmetic on the line always
 * adds up to the subtotal it shows.
 */
function roomLine(item: NewReservationTelegramData["items"][number]) {
  const charges =
    item.chargesClp > 0 ? ` + cargos ${formatClp(item.chargesClp)}` : "";
  return `- ${item.roomName}, ${guestCountLabel(item.guestCount)}: ${formatClp(
    item.nightlyPriceClp
  )} x ${nightsLabel(item.nights)}${charges} = ${formatClp(item.subtotalClp)}`;
}

/**
 * Plain text on purpose: the message is sent without a parse mode, so a
 * guest name with `*`, `_` or `<` can never break the formatting or be read
 * as markup. The guest's email is included because the administrator asked
 * for it; phone, invoice and payment data stay out.
 */
export function renderNewReservationTelegramMessage(
  data: NewReservationTelegramData
) {
  const origin = data.origin === "website" ? "sitio web" : data.origin;
  const couponDiscountClp = discountWithinTotalClp(data.items, data.totalClp);

  return [
    `Nueva reserva confirmada (${origin})`,
    `Código: ${data.publicId}`,
    `Reservada el: ${createdAtFormat.format(data.createdAt)}`,
    `Entrada: ${formatLongDate(data.checkIn)}`,
    `Salida: ${formatLongDate(data.checkOut)} (${nightsLabel(data.nights)})`,
    ...(data.guestName ? [`Huésped: ${data.guestName}`] : []),
    ...(data.guestEmail ? [`Correo: ${data.guestEmail}`] : []),
    "Habitaciones:",
    ...data.items.map(roomLine),
    ...(data.coupon
      ? [
          `CON CUPÓN: ${couponSummaryLine(data.coupon, couponDiscountClp, formatClp)}`,
          `Total sin cupón: ${formatClp(data.totalClp + couponDiscountClp)}`,
        ]
      : ["Cupón: sin cupón"]),
    ...(data.invoiceVatClp === undefined
      ? [`Total: ${formatClp(data.totalClp)}`]
      : [
          `Total neto: ${formatClp(data.totalClp)}`,
          `IVA 19 %: ${formatClp(data.invoiceVatClp)}`,
          `Total con factura: ${formatClp(data.totalClp + data.invoiceVatClp)}`,
        ]),
    ...(data.origin === "website"
      ? ["Pendiente: bloquear las fechas en Airbnb y Booking."]
      : []),
  ].join("\n");
}

/**
 * "2 x Cabaña Alerce: CLP 60.000 x 2 noches = CLP 240.000". The quantity
 * leads because a quotation can ask for several units of the same room.
 */
function quotationLine(line: CompanyQuotationEmailData["lines"][number]) {
  return `- ${line.quantity} x ${line.name}: ${formatClp(
    line.nightlyPriceClp
  )} x ${nightsLabel(line.nights)} = ${formatClp(line.subtotalClp)}`;
}

/**
 * Administrative Telegram alert for a company quotation request, read from
 * the persisted quotation like its email. Same plain-text rule as the
 * reservation alert. It reports the contact's name and email, as the
 * reservation alert does; the phone and the free-text message stay in the
 * administrative email.
 */
export function renderCompanyQuotationTelegramMessage(
  data: CompanyQuotationEmailData
) {
  const breakfast = data.breakfastRequested
    ? [
        `- Desayuno: ${data.breakfastQuantity ?? 0} x ${formatClp(
          data.breakfastUnitPriceClp ?? 0
        )} x ${nightsLabel(data.nights)} = ${formatClp(
          data.breakfastSubtotalClp
        )}`,
      ]
    : [];

  return [
    "Nueva cotización empresarial",
    `Cotizada el: ${createdAtFormat.format(data.createdAt)}`,
    `Empresa: ${data.company}`,
    `Contacto: ${data.contact}`,
    `Correo: ${data.email}`,
    `Entrada: ${formatLongDate(data.checkIn)}`,
    `Salida: ${formatLongDate(data.checkOut)} (${nightsLabel(data.nights)})`,
    `Personas: ${data.guestCount}`,
    `Estacionamiento: ${data.requireParking ? "Sí" : "No"}`,
    "Habitaciones:",
    ...data.lines.map(quotationLine),
    ...breakfast,
    `Total estimado: ${formatClp(data.totalClp)}`,
    "Es una cotización, no una reserva confirmada.",
  ].join("\n");
}
