import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PayAtPropertyCollectionForm } from "@/features/payments/pay-at-property-collection-form";
import { ToastProvider } from "@/presentation/organisms";

function form(totalClp: number) {
  return (
    <ToastProvider>
      <PayAtPropertyCollectionForm
        action={vi.fn()}
        reservationId="reservation-1"
        totalClp={totalClp}
      />
    </ToastProvider>
  );
}

describe("pay at property collection form", () => {
  it("follows the pending balance when an invoice adds the IVA", () => {
    const { rerender } = render(form(100_000));
    expect(screen.getByLabelText("Monto")).toHaveValue(100_000);

    rerender(form(119_000));

    expect(screen.getByLabelText("Monto")).toHaveValue(119_000);
  });
});
