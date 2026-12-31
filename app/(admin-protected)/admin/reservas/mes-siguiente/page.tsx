import Link from "next/link";

import {
  cashFlowMonthLabel,
  nextMonth,
  previousMonth,
} from "@/features/admin/cash-flow";
import { moveCashFlowReservationAction } from "@/features/admin/cash-flow-carryover-actions";
import { getCashFlowReservations } from "@/features/admin/cash-flow-carryover-data";
import { CashFlowCarryoverList } from "@/features/admin/cash-flow-carryover-list";
import { resolveAdminDashboardPeriod } from "@/features/admin/dashboard";
import { requireAdministrator } from "@/infrastructure/auth/authorization";

export const dynamic = "force-dynamic";

const linkClass =
  "inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline";

export default async function CarryoverReservationsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ month?: string }> }>) {
  await requireAdministrator();
  const { month: requested } = await searchParams;
  // Without a valid month it resolves to the current one.
  const month = resolveAdminDashboardPeriod({ month: requested }).month!;
  const following = nextMonth(month);
  const reservations = await getCashFlowReservations(month);
  const pageOf = (value: string) =>
    `/admin/reservas/mes-siguiente?month=${value}`;

  return (
    <section className="space-y-4">
      <header>
        <h1 className="font-heading text-title">Pasar al mes siguiente</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Marca las reservas de {cashFlowMonthLabel(month)} que llegaron después
          de cerrar el mes. En el flujo de caja su plata cuenta como remanente
          en {cashFlowMonthLabel(following)}. Las fechas, los pagos y el resto
          del resumen no cambian.
        </p>
      </header>
      <nav
        aria-label="Mes de entrada"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <Link className={linkClass} href={pageOf(previousMonth(month))}>
          ← {cashFlowMonthLabel(previousMonth(month))}
        </Link>
        <h2 className="font-heading text-base font-bold">
          Entradas de {cashFlowMonthLabel(month)}
        </h2>
        <Link className={linkClass} href={pageOf(following)}>
          {cashFlowMonthLabel(following)} →
        </Link>
      </nav>
      {!reservations ? (
        <p
          className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground"
          role="alert"
        >
          No pudimos cargar las reservas de este mes. Inténtalo más tarde.
        </p>
      ) : reservations.length === 0 ? (
        <p
          className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground"
          role="status"
        >
          No hay reservas con entrada en {cashFlowMonthLabel(month)}.
        </p>
      ) : (
        <CashFlowCarryoverList
          key={month}
          month={month}
          move={moveCashFlowReservationAction}
          reservations={reservations}
        />
      )}
      <Link className={linkClass} href={`/admin?month=${following}`}>
        Ver el flujo de caja de {cashFlowMonthLabel(following)}
      </Link>
    </section>
  );
}
