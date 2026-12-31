import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getAdminDashboardMonthlySummary } from "@/infrastructure/database/admin-dashboard-summary-source";
import { createDrizzleCashFlowCarryoverRepository } from "@/infrastructure/database/cash-flow-carryover-repository";
import * as schema from "@/persistence/schema";

const integrationUrl = process.env.VISTA_VALLE_POSTGRES_INTEGRATION_URL;
const enabled =
  process.env.POSTGRES_RESERVATION_INTEGRATION_ENABLED === "true" &&
  typeof integrationUrl === "string";

if (!enabled) {
  describe.skip("PostgreSQL cash flow carryovers integration", () => {
    it("requires the explicit integration runner", () => {});
  });
} else {
  describe("PostgreSQL cash flow carryovers integration", () => {
    const sql = postgres(integrationUrl!, { max: 2 });
    const db = drizzle(sql, { schema });
    const repository = createDrizzleCashFlowCarryoverRepository(db);
    const actorUserId = "00000000-0000-4000-8000-000000000901";
    const ids: Record<string, string> = {};
    const approve = async (
      reservationId: string,
      amountClp: number,
      externalReference: string
    ) => {
      await db.insert(schema.payments).values({
        amountClp,
        externalReference,
        mode: "pay_at_property",
        provider: "pay_at_property",
        reservationId,
        status: "approved",
      });
    };
    const move = (name: string) =>
      repository.moveToNextMonth({ actorUserId, reservationId: ids[name]! });
    const movedIn = async (from: string, to = from) =>
      (await repository.listBetween(from, to)).map(
        ({ amountClp, guest, month, paymentPending }) =>
          `${guest} ${amountClp} ${month}${paymentPending ? " pendiente" : ""}`
      );

    beforeAll(async () => {
      const [guest] = await db
        .insert(schema.guests)
        .values({
          email: "carryover@example.test",
          firstName: "Ana",
          lastName: "Rojas",
          phone: "+56900000000",
        })
        .returning({ id: schema.guests.id });
      const add = async (
        name: string,
        values: Partial<typeof schema.reservations.$inferInsert>,
        paid: readonly number[] = []
      ) => {
        const [row] = await db
          .insert(schema.reservations)
          .values({
            checkIn: "2041-12-30",
            checkOut: "2041-12-31",
            guestId: guest!.id,
            origin: "whatsapp",
            paymentMode: "pay_at_property",
            publicId: `CARRY-${name}`,
            status: "confirmed",
            totalClp: 42_000,
            ...values,
          } as typeof schema.reservations.$inferInsert)
          .returning({ id: schema.reservations.id });
        ids[name] = row!.id;
        for (const [index, amountClp] of paid.entries())
          await approve(row!.id, amountClp, `carry-${name}-${index}`);
      };
      const invoice = {
        invoiceBusinessActivity: "Giro",
        invoiceEmail: "factura@example.test",
        invoiceName: "Empresa",
        invoicePhone: "+56900000000",
        invoiceRequested: true,
        invoiceRut: "76086428-5",
      };
      await add("paid", {}, [20_000, 22_000]);
      await add("invoiced", invoice);
      await add("kept", {}, [42_000]);
      await add("cancelled", { status: "cancelled" }, [42_000]);
    });

    afterAll(async () => {
      await sql.end({ timeout: 5 });
    });

    it("moves valid reservations from December to January, with all their payments", async () => {
      expect(await move("paid")).toBe("2042-01");
      expect(await move("paid")).toBe("2042-01");
      expect(await move("invoiced")).toBe("2042-01");
      expect(await move("cancelled")).toBeNull();
      const moved = [
        "Ana Rojas 42000 2042-01",
        "Ana Rojas 7980 2042-01 pendiente",
      ];
      expect((await movedIn("2041-12")).sort()).toEqual(moved);
      expect((await movedIn("2042-01", "2042-12")).sort()).toEqual(moved);
      expect(await movedIn("2041-11")).toEqual([]);
      expect(await movedIn("2042-02", "2042-12")).toEqual([]);
    });

    it("counts them in every figure of January, and only what stayed in December", async () => {
      const [room] = await db
        .insert(schema.rooms)
        .values({
          active: true,
          baseNightlyPriceClp: 42_000,
          bathroomDescription: "Baño privado",
          bedConfiguration: "Una cama",
          bedCount: 1,
          capacity: 2,
          description: "Habitación de prueba",
          name: "Habitación Remanente",
          slug: "habitacion-remanente",
        })
        .returning({ id: schema.rooms.id });
      // Leaves on January 2nd: two nights in December and one in January.
      await sql`update reservations set check_out = '2042-01-02' where id = ${ids.paid!}`;
      for (const [name, nights] of [
        ["paid", 3],
        ["kept", 1],
      ] as const)
        await db.insert(schema.reservationItems).values({
          chargesClp: 0,
          nightlyPriceClp: 42_000,
          nights,
          reservationId: ids[name]!,
          roomId: room!.id,
          subtotalClp: 42_000,
        });
      const figuresOf = async (from: string, to: string) => {
        const summary = await getAdminDashboardMonthlySummary(
          db,
          { from, to },
          { from, to }
        );
        return {
          channelClp: summary.channelBreakdown.find(
            ({ origin }) => origin === "whatsapp"
          )?.approvedAmountClp,
          earnedClp: summary.totalEarnedClp,
          nights: summary.roomOccupancy.find(
            ({ roomId }) => roomId === room!.id
          )?.occupiedNights,
          reservations: summary.validReservationCount,
          sales: summary.dailySales
            .filter(({ reservationCount }) => reservationCount > 0)
            .map(({ amountClp, day }) => `${day} ${amountClp}`),
          vatByMonthClp: summary.vatByMonthClp,
          vatClp: summary.invoiceVatClp,
        };
      };
      expect(await figuresOf("2041-12-01", "2041-12-31")).toEqual({
        channelClp: 42_000,
        earnedClp: 42_000,
        nights: 1,
        reservations: 1,
        sales: ["2041-12-30 42000"],
        vatByMonthClp: {},
        vatClp: 0,
      });
      const january = {
        channelClp: 42_000,
        earnedClp: 42_000 + 7_980,
        nights: 3,
        reservations: 2,
        sales: ["2042-01-01 42000"],
        vatByMonthClp: { "2042-01": 7_980 },
        vatClp: 7_980,
      };
      expect(await figuresOf("2042-01-01", "2042-01-31")).toEqual(january);
      expect(await figuresOf("2042-01-01", "2042-12-31")).toEqual(january);
      expect(await figuresOf("2042-02-01", "2042-02-28")).toMatchObject({
        earnedClp: 0,
        nights: 0,
        reservations: 0,
      });
      const both = await figuresOf("2041-12-01", "2042-01-31");
      expect(both).toMatchObject({
        earnedClp: 91_980,
        nights: 4,
        reservations: 3,
      });
    });

    it("lists the month's valid reservations and which ones were moved", async () => {
      const rows = await repository.listReservations("2041-12");
      expect(rows).toHaveLength(3);
      const byId = new Map(rows.map((row) => [row.id, row]));
      expect(byId.get(ids.invoiced!)).toMatchObject({
        countsInMonth: "2042-01",
        paymentPending: true,
        totalClp: 49_980,
      });
      expect(byId.get(ids.kept!)?.countsInMonth).toBeUndefined();
    });

    it("follows the payment, the cancellation and the dates of the reservation", async () => {
      await approve(ids.invoiced!, 49_980, "carry-late");
      expect(await movedIn("2042-01")).toContain("Ana Rojas 49980 2042-01");

      await sql`update reservations set status = 'cancelled' where id = ${ids.invoiced!}`;
      expect(await movedIn("2042-01")).toEqual(["Ana Rojas 42000 2042-01"]);

      // Its check-in is now in the month it was moved to: nothing left to move.
      await sql`update reservations set check_in = '2042-01-05', check_out = '2042-01-06' where id = ${ids.paid!}`;
      expect(await movedIn("2041-12", "2042-12")).toEqual([]);
      expect(await repository.listReservations("2042-01")).toMatchObject([
        { countsInMonth: undefined, id: ids.paid },
      ]);
    });

    it("counts it in its own month again", async () => {
      await move("kept");
      expect(await movedIn("2041-12")).toHaveLength(1);
      await repository.clear(ids.kept!);
      expect(await movedIn("2041-12")).toEqual([]);
    });
  });
}
