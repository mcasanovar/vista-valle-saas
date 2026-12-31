"use client";

import Link from "next/link";
import { useState } from "react";

import {
  cashFlowMonthLabel,
  nextMonth,
  type CashFlowReservation,
} from "./cash-flow";
import type { CashFlowCarryoverActionResult } from "./cash-flow-carryover-actions";

type Props = Readonly<{
  month: string;
  move: (data: FormData) => Promise<CashFlowCarryoverActionResult>;
  reservations: readonly CashFlowReservation[];
}>;

const currency = new Intl.NumberFormat("es-CL", {
  currency: "CLP",
  maximumFractionDigits: 0,
  style: "currency",
});
const lodgingDate = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const createdDate = new Intl.DateTimeFormat("es-CL", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Santiago",
});

const formatLodgingDate = (value: string) =>
  lodgingDate.format(new Date(`${value}T12:00:00.000Z`));

/**
 * Picks which reservations of a closed month the cash flow counts in the next
 * one (`carry-over-late-reservations`). Each box saves on its own, so undoing
 * is unticking it.
 */
export function CashFlowCarryoverList({ month, move, reservations }: Props) {
  const [movedTo, setMovedTo] = useState<
    Readonly<Record<string, string | null | undefined>>
  >(() =>
    Object.fromEntries(
      reservations.map(({ countsInMonth, id }) => [id, countsInMonth])
    )
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Readonly<{
    id: string;
    message: string;
    ok: boolean;
  }> | null>(null);

  const change = async (id: string, moved: boolean) => {
    setPendingId(id);
    setFeedback(null);
    const data = new FormData();
    data.set("reservationId", id);
    data.set("moved", String(moved));
    try {
      const result = await move(data);
      setFeedback({ id, message: result.message, ok: result.ok });
      if (result.ok)
        setMovedTo((current) => ({ ...current, [id]: result.countsInMonth }));
    } catch {
      setFeedback({
        id,
        message: "No pudimos confirmar el cambio. Actualiza la página.",
        ok: false,
      });
    } finally {
      setPendingId(null);
    }
  };

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {reservations.map((reservation) => {
        const { id } = reservation;
        const countsInMonth = movedTo[id];
        return (
          <li className="px-4 py-3" key={id}>
            <div className="flex items-start gap-3">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3">
                <input
                  checked={Boolean(countsInMonth)}
                  className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
                  disabled={pendingId !== null}
                  onChange={(event) =>
                    void change(id, event.currentTarget.checked)
                  }
                  type="checkbox"
                />
                <span className="min-w-0 text-sm">
                  <span className="block font-semibold break-words text-foreground">
                    {reservation.guest}
                  </span>
                  <span className="block text-muted-foreground">
                    {formatLodgingDate(reservation.checkIn)} al{" "}
                    {formatLodgingDate(reservation.checkOut)}
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    Creada el {createdDate.format(reservation.createdAt)}
                  </span>
                </span>
              </label>
              <div className="shrink-0 text-right text-sm">
                <p className="font-semibold">
                  {currency.format(reservation.totalClp)}
                </p>
                <Link
                  aria-label={`Ver la reserva de ${reservation.guest}`}
                  className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline"
                  href={`/admin/reservas/${id}`}
                >
                  Ver
                </Link>
              </div>
            </div>
            {reservation.paymentPending ? (
              <p className="mt-1 text-[13px] text-[var(--admin-warning)]">
                Pago pendiente: entrará a{" "}
                {cashFlowMonthLabel(countsInMonth ?? month)} cuando lo
                registres.
              </p>
            ) : null}
            {countsInMonth ? (
              <p className="mt-1 text-[13px] font-semibold text-accent">
                {countsInMonth === nextMonth(month)
                  ? "Pasa al mes siguiente"
                  : `Pasa a ${cashFlowMonthLabel(countsInMonth)}`}
              </p>
            ) : null}
            {feedback?.id === id ? (
              <p
                className={`mt-1 text-sm ${feedback.ok ? "text-[var(--admin-success)]" : "text-[var(--admin-danger)]"}`}
                role={feedback.ok ? "status" : "alert"}
              >
                {feedback.message}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
