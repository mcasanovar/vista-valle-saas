import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { createDrizzleCashFlowExpenseRepository } from "@/infrastructure/database/cash-flow-expense-repository";
import { createDrizzleCashFlowVatRepository } from "@/infrastructure/database/cash-flow-vat-repository";
import * as schema from "@/persistence/schema";

const integrationUrl = process.env.VISTA_VALLE_POSTGRES_INTEGRATION_URL;
const enabled =
  process.env.POSTGRES_RESERVATION_INTEGRATION_ENABLED === "true" &&
  typeof integrationUrl === "string";

if (!enabled) {
  describe.skip("PostgreSQL cash flow expenses integration", () => {
    it("requires the explicit integration runner", () => {});
  });
} else {
  describe("PostgreSQL cash flow expenses integration", () => {
    const sql = postgres(integrationUrl!, { max: 4 });
    const repository = createDrizzleCashFlowExpenseRepository(
      drizzle(sql, { schema })
    );
    const actorUserId = "00000000-0000-4000-8000-000000000901";
    const listIn = async (month: string) =>
      (await repository.listBetween(month, month)).map(
        ({ amountClp, category, description, endsMonth, startsMonth }) =>
          `${category} ${description} ${amountClp} ${startsMonth} ${endsMonth ?? "sigue"}`
      );
    const idIn = async (month: string, description: string) =>
      (await repository.listBetween(month, month)).find(
        (item) => item.description === description
      )!.id;

    afterAll(async () => {
      await sql.end({ timeout: 5 });
    });

    it("edits and ends an installment without touching its previous months", async () => {
      await repository.create({
        actorUserId,
        amountClp: 300_000,
        category: "financial",
        description: "Crédito",
        month: "2034-01",
      });
      await repository.update(await idIn("2034-06", "Crédito"), "2034-06", {
        actorUserId,
        amountClp: 310_000,
        description: "Crédito",
        month: "2034-06",
      });
      expect(await listIn("2033-12")).toEqual([]);
      expect(await listIn("2034-05")).toEqual([
        "financial Crédito 300000 2034-01 2034-05",
      ]);
      expect(await listIn("2035-02")).toEqual([
        "financial Crédito 310000 2034-06 sigue",
      ]);

      const id = await idIn("2035-01", "Crédito");
      expect(await repository.remove(id, "2035-01")).toBe(true);
      expect(await repository.remove(id, "2035-01")).toBe(false);
      expect(await listIn("2035-01")).toEqual([]);
      expect(await listIn("2034-12")).toEqual([
        "financial Crédito 310000 2034-06 2034-12",
      ]);
      expect(await repository.listBetween("2034-01", "2034-12")).toHaveLength(
        2
      );
    });

    it("moves and deletes a monthly expense", async () => {
      const base = {
        actorUserId,
        amountClp: 20_000,
        category: "variable" as const,
        description: "Aseo",
      };
      await repository.create({ ...base, month: "2036-02" });
      const id = await idIn("2036-02", "Aseo");
      expect(
        await repository.update(id, "2036-02", { ...base, month: "2036-01" })
      ).toBe(true);
      expect(await listIn("2036-02")).toEqual([]);
      expect(await listIn("2036-01")).toEqual([
        "variable Aseo 20000 2036-01 2036-01",
      ]);
      expect(await repository.remove(id, "2036-01")).toBe(true);
      expect(await listIn("2036-01")).toEqual([]);
    });

    it("copies the fixed expenses once, even when asked twice at the same time", async () => {
      for (const description of ["Luz", "Agua"])
        await repository.create({
          actorUserId,
          amountClp: 10_000,
          category: "fixed",
          description,
          month: "2037-01",
        });
      const copy = () =>
        repository.copyFixedFromPreviousMonth("2037-02", { actorUserId });
      const results = await Promise.all([copy(), copy(), copy()]);
      expect(results.reduce((sum, { copied }) => sum + copied, 0)).toBe(2);
      expect(await listIn("2037-02")).toHaveLength(2);

      const id = await idIn("2037-02", "Agua");
      await repository.update(id, "2037-02", {
        actorUserId,
        amountClp: 12_000,
        description: "Agua potable",
        month: "2037-02",
      });
      expect(await copy()).toEqual({ copied: 0, found: 2 });
      expect(await listIn("2037-02")).toHaveLength(2);
    });

    it("keeps one IVA amount per month and forgets it", async () => {
      const vat = createDrizzleCashFlowVatRepository(drizzle(sql, { schema }));
      await vat.set({ actorUserId, amountClp: 10_000, month: "2038-01" });
      await vat.set({ actorUserId, amountClp: 0, month: "2038-01" });
      await vat.set({ actorUserId, amountClp: 5_000, month: "2038-03" });
      expect(await vat.listBetween("2038-01", "2038-02")).toEqual([
        { amountClp: 0, month: "2038-01" },
      ]);
      await vat.clear("2038-01");
      expect(await vat.listBetween("2038-01", "2038-12")).toEqual([
        { amountClp: 5_000, month: "2038-03" },
      ]);
    });
  });
}
