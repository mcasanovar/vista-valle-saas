/**
 * IVA of a reservation that requires an invoice (`add-invoice-vat-to-reservations`).
 *
 * Every persisted reservation amount - nightly values, room subtotals and
 * `totalClp` - is **net**. When the reservation requires an invoice, 19 % is
 * billed on top of that net value. The IVA is derived here and never stored,
 * so it follows any later edit of the stay or of the nightly values. Pure and
 * free of server-only imports: client forms use it for their previews.
 */
export const INVOICE_VAT_PERCENT = 19;

export type InvoiceAmounts = Readonly<{
  netClp: number;
  totalClp: number;
  vatClp: number;
}>;

export function invoiceAmountsOf(netClp: number): InvoiceAmounts {
  const vatClp = Math.round((netClp * INVOICE_VAT_PERCENT) / 100);
  return Object.freeze({ netClp, totalClp: netClp + vatClp, vatClp });
}

/** What the guest owes for a reservation: the net total, plus IVA when it requires an invoice. */
export function amountDueClp(netClp: number, invoiceRequested: boolean) {
  return invoiceRequested ? invoiceAmountsOf(netClp).totalClp : netClp;
}

/**
 * The IVA of an invoiced reservation that its approved payments do not cover
 * yet. Payments settle the net value first, so whatever exceeds it is IVA
 * already received: adding this to them counts the IVA exactly once.
 */
export function uncollectedVatClp(netClp: number, approvedClp: number) {
  const collectedVatClp = Math.max(approvedClp - netClp, 0);
  return Math.max(invoiceAmountsOf(netClp).vatClp - collectedVatClp, 0);
}

/**
 * The IVA a notification reports for a reservation that requires an invoice;
 * nothing at all otherwise, so messages without an invoice stay as they were.
 */
export function invoiceVatOf(
  reservation: Readonly<{ invoiceRequest?: unknown; totalClp: number }>
): Readonly<{ invoiceVatClp?: number }> {
  return reservation.invoiceRequest
    ? { invoiceVatClp: invoiceAmountsOf(reservation.totalClp).vatClp }
    : {};
}
