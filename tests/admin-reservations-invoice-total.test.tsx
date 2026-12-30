import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { AdminReservationListRow } from "@/infrastructure/database/admin-reservation-source";

const mocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/reservas",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/infrastructure/database/server", () => ({
  createDatabaseBoundary: () => ({ context: "production" }),
}));
vi.mock("@/infrastructure/database/client", () => ({
  createProductionDatabase: () => ({}),
}));
vi.mock("@/infrastructure/database/admin-reservation-source", () => ({
  listAdminReservations: mocks.list,
}));

import ReservationsPage from "../app/(admin-protected)/admin/reservas/page";

const ROW: AdminReservationListRow = {
  checkIn: "2026-11-01",
  checkOut: "2026-11-02",
  couponDiscountClp: 0,
  createdAt: new Date("2026-10-01T12:00:00Z"),
  guestName: "Ana Pérez",
  id: "reservation-1",
  invoiceRequested: false,
  origin: "whatsapp",
  paymentStatus: "pending",
  publicId: "VV-abc",
  rooms: ["Valle"],
  status: "confirmed",
  totalClp: 100_000,
};

async function renderTotalCell(invoiceRequested: boolean) {
  mocks.list.mockResolvedValue({
    page: 1,
    pageSize: 20,
    rows: [{ ...ROW, invoiceRequested }],
    total: 1,
  });
  render(await ReservationsPage({ searchParams: Promise.resolve({}) }));
  const row = screen.getByRole("link", { name: /Ana Pérez/ });
  return within(row).getAllByRole("cell").at(-1)!;
}

describe("reservations list total", () => {
  it("shows the total with IVA, the net and the IVA when the reservation requires an invoice", async () => {
    const cell = await renderTotalCell(true);
    expect(within(cell).getByText("$119.000")).toBeInTheDocument();
    expect(within(cell).getByText("Neto $100.000")).toBeInTheDocument();
    expect(within(cell).getByText("IVA (19 %) $19.000")).toBeInTheDocument();
  });

  it("shows only the total otherwise", async () => {
    const cell = await renderTotalCell(false);
    expect(cell).toHaveTextContent(/^\$100\.000$/);
  });
});
