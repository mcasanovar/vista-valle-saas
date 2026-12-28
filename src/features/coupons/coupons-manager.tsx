"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";

import { Button, Input, Label } from "@/presentation/atoms";
import { useToast } from "@/presentation/organisms/toast";

import type { CreateCouponActionResult } from "./actions";
import {
  couponDateLabel,
  couponDiscountLabel,
  type CouponDiscountType,
  type CouponStatus,
} from "./coupon";

export type CouponRow = Readonly<{
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  expiresOn: string;
  recipientName?: string;
  reservationId?: string;
  reservationPublicId?: string;
  status: CouponStatus;
}>;

const statusLabels: Record<CouponStatus, string> = {
  available: "Disponible",
  expired: "Vencido",
  redeemed: "Usado",
  reserved: "Tomado",
};

const statusClasses: Record<CouponStatus, string> = {
  available: "bg-[var(--admin-success-background)] text-[var(--admin-success)]",
  expired: "bg-muted text-[var(--admin-neutral)]",
  redeemed: "bg-muted text-foreground",
  reserved: "bg-[var(--admin-warning-background)] text-[var(--admin-warning)]",
};

const controlClass =
  "min-h-11 w-full rounded-md border border-border bg-card px-3 text-sm";

function shareText(row: CouponRow, url: string) {
  const greeting = row.recipientName ? `Hola ${row.recipientName}, ` : "";
  return `${greeting}tienes un cupón de ${couponDiscountLabel(row)} de descuento en Vista Valle, válido hasta el ${couponDateLabel(row.expiresOn)}: ${url}`;
}

export function CouponsManager({
  coupons,
  create,
  maxExpiresOn,
  today,
}: Readonly<{
  coupons: readonly CouponRow[];
  create: (data: FormData) => Promise<CreateCouponActionResult>;
  maxExpiresOn: string;
  today: string;
}>) {
  const formRef = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<CouponDiscountType>("percent");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const { notify } = useToast();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage(undefined);
    try {
      const result = await create(new FormData(event.currentTarget));
      if (result.ok) {
        formRef.current?.reset();
        setType("percent");
        setMessage(`Cupón ${result.code} creado.`);
        notify("success", `Cupón ${result.code} creado.`);
      } else {
        setMessage(result.message);
        notify("error", result.message);
      }
    } finally {
      setPending(false);
    }
  };

  const linkOf = (row: CouponRow) =>
    `${window.location.origin}/cupon/${row.code}`;

  const copy = async (row: CouponRow) => {
    try {
      await navigator.clipboard.writeText(linkOf(row));
      notify("success", "Link copiado.");
    } catch {
      notify("error", "No pudimos copiar el link.");
    }
  };

  const openWhatsApp = (row: CouponRow) => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(shareText(row, linkOf(row)))}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const openEmail = (row: CouponRow) => {
    const subject = "Tu cupón de Vista Valle";
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(shareText(row, linkOf(row)))}`;
  };

  return (
    <div className="space-y-4">
      <form
        ref={formRef}
        onSubmit={submit}
        aria-label="Crear cupón"
        className="grid gap-4 rounded-xl border border-border bg-card p-4 tablet:grid-cols-2 laptop:grid-cols-[repeat(4,minmax(0,1fr))_auto] laptop:items-end"
      >
        <div>
          <Label htmlFor="coupon-type">Tipo de descuento</Label>
          <select
            id="coupon-type"
            name="discountType"
            className={controlClass}
            value={type}
            onChange={(event) =>
              setType(event.target.value as CouponDiscountType)
            }
          >
            <option value="percent">Porcentaje</option>
            <option value="amount">Monto fijo</option>
          </select>
        </div>
        <div>
          <Label htmlFor="coupon-value" required>
            {type === "percent" ? "Porcentaje (1 a 100)" : "Monto en pesos"}
          </Label>
          <Input
            id="coupon-value"
            name="discountValue"
            type="number"
            inputMode="numeric"
            min={1}
            max={type === "percent" ? 100 : undefined}
            step={1}
            required
          />
        </div>
        <div>
          <Label htmlFor="coupon-expiry" required>
            Vence el
          </Label>
          <Input
            id="coupon-expiry"
            name="expiresOn"
            type="date"
            min={today}
            max={maxExpiresOn}
            defaultValue={maxExpiresOn}
            required
          />
        </div>
        <div>
          <Label htmlFor="coupon-recipient">Para quién (opcional)</Label>
          <Input
            id="coupon-recipient"
            name="recipientName"
            type="text"
            maxLength={80}
          />
        </div>
        <Button type="submit" loading={pending}>
          Crear cupón
        </Button>
        {message ? (
          <p
            role="status"
            className="text-sm tablet:col-span-2 laptop:col-span-5"
          >
            {message}
          </p>
        ) : null}
      </form>

      {coupons.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          Todavía no hay cupones.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {[
                  "Código",
                  "Descuento",
                  "Para",
                  "Vence",
                  "Estado",
                  "Compartir",
                ].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-3">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {coupons.map((row) => (
                <tr key={row.code} className="border-t border-border">
                  <td className="px-4 py-3 font-semibold whitespace-nowrap">
                    {row.code}
                  </td>
                  <td className="px-4 py-3">{couponDiscountLabel(row)}</td>
                  <td className="px-4 py-3">{row.recipientName ?? "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {couponDateLabel(row.expiresOn)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${statusClasses[row.status]}`}
                    >
                      {statusLabels[row.status]}
                    </span>
                    {row.reservationId ? (
                      <Link
                        href={`/admin/reservas/${row.reservationId}`}
                        className="mt-1 block text-xs underline underline-offset-4"
                      >
                        Ver reserva
                      </Link>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/cupon/${row.code}`}
                        target="_blank"
                        className="inline-flex min-h-11 items-center px-2 text-xs font-semibold underline underline-offset-4"
                        aria-label={`Ver cupón ${row.code}`}
                      >
                        Ver
                      </Link>
                      <Button
                        variant="secondary"
                        onClick={() => copy(row)}
                        aria-label={`Copiar link del cupón ${row.code}`}
                      >
                        Copiar link
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => openWhatsApp(row)}
                        aria-label={`Enviar cupón ${row.code} por WhatsApp`}
                      >
                        WhatsApp
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => openEmail(row)}
                        aria-label={`Enviar cupón ${row.code} por correo`}
                      >
                        Correo
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
