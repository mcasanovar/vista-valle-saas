import "server-only";

import { createProductionDatabase } from "@/infrastructure/database/client";
import { createDrizzleCouponRepository } from "@/infrastructure/database/coupon-repository";
import { createDatabaseBoundary } from "@/infrastructure/database/server";

import {
  getCanonicalMockCouponLedger,
  type CouponRepository,
} from "./coupon-repository";

export function getCouponRepository(): CouponRepository {
  const boundary = createDatabaseBoundary();
  return boundary.context === "production"
    ? createDrizzleCouponRepository(createProductionDatabase(boundary))
    : getCanonicalMockCouponLedger();
}
