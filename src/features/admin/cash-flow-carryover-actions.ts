"use server";
import { revalidatePath } from "next/cache";

import { requireAdministrator } from "@/infrastructure/auth/authorization";
import { captureServerException } from "@/infrastructure/observability/sentry";

import {
  cashFlowMonthLabel,
  CashFlowInputError,
  parseCashFlowReservationId,
} from "./cash-flow";
import { getCashFlowCarryoverRepository } from "./cash-flow-source";

/** On success, the later month the reservation counts in, or `null` in its own. */
export type CashFlowCarryoverActionResult =
  | Readonly<{ countsInMonth: string | null; message: string; ok: true }>
  | Readonly<{ message: string; ok: false }>;

/**
 * Counts a reservation in the month after its check-in, or in its own again
 * when the form carries `moved=false`. Only the cash flow changes: the server
 * works the month out from the reservation, never from the form.
 */
export async function moveCashFlowReservationAction(
  data: FormData
): Promise<CashFlowCarryoverActionResult> {
  const session = await requireAdministrator();
  try {
    const reservationId = parseCashFlowReservationId(data.get("reservationId"));
    const repository = getCashFlowCarryoverRepository();
    let countsInMonth: string | null = null;
    if (data.get("moved") === "false") {
      await repository.clear(reservationId);
    } else {
      countsInMonth = await repository.moveToNextMonth({
        actorUserId: session.user.id,
        reservationId,
      });
      if (!countsInMonth)
        throw new CashFlowInputError(
          "Esa reserva ya no está vigente. Actualiza la página."
        );
    }
    revalidatePath("/admin");
    revalidatePath("/admin/reservas/mes-siguiente");
    return Object.freeze({
      countsInMonth,
      message: countsInMonth
        ? `Ahora cuenta en ${cashFlowMonthLabel(countsInMonth)}.`
        : "Vuelve a contar en el mes de su entrada.",
      ok: true as const,
    });
  } catch (error) {
    if (error instanceof CashFlowInputError)
      return Object.freeze({ message: error.message, ok: false as const });
    await captureServerException("cash_flow.carryover_save_failed", error);
    return Object.freeze({
      message: "No pudimos guardar el cambio. Inténtalo nuevamente.",
      ok: false as const,
    });
  }
}
