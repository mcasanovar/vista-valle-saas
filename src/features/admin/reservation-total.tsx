import { INVOICE_VAT_PERCENT, invoiceAmountsOf } from "@/features/reservations";

const currency = new Intl.NumberFormat("es-CL", {
  currency: "CLP",
  maximumFractionDigits: 0,
  style: "currency",
});

type Props = Readonly<{ invoiceRequested: boolean; netClp: number }>;

/** Table cell: the reservation total, broken down with its IVA when it requires an invoice. */
export function ReservationTotalCell({ invoiceRequested, netClp }: Props) {
  if (!invoiceRequested) {
    return <span className="font-bold">{currency.format(netClp)}</span>;
  }
  const { totalClp, vatClp } = invoiceAmountsOf(netClp);
  return (
    <>
      <span className="font-bold">{currency.format(totalClp)}</span>
      <span className="mt-1 block text-xs text-muted-foreground">
        Neto {currency.format(netClp)}
      </span>
      <span className="block text-xs text-muted-foreground">
        IVA ({INVOICE_VAT_PERCENT} %) {currency.format(vatClp)}
      </span>
    </>
  );
}
