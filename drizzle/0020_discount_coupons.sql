CREATE TYPE "public"."coupon_discount_type" AS ENUM('percent', 'amount');--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(20) NOT NULL,
	"discount_type" "coupon_discount_type" NOT NULL,
	"discount_value" integer NOT NULL,
	"expires_on" date NOT NULL,
	"recipient_name" varchar(80),
	"created_by_user_id" uuid NOT NULL,
	"reservation_id" uuid,
	"hold_id" uuid,
	"discount_clp" integer,
	"redeemed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_value_positive" CHECK ("coupons"."discount_value" > 0),
	CONSTRAINT "coupons_percent_within_range" CHECK ("coupons"."discount_type" <> 'percent' OR "coupons"."discount_value" <= 100),
	CONSTRAINT "coupons_redeemed_with_reservation" CHECK ("coupons"."redeemed_at" IS NULL OR "coupons"."reservation_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "reservation_coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reservation_id" uuid NOT NULL,
	"coupon_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" DROP CONSTRAINT "payments_amount_positive";--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_hold_id_reservation_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."reservation_holds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_coupons" ADD CONSTRAINT "reservation_coupons_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_coupons" ADD CONSTRAINT "reservation_coupons_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reservation_coupons_reservation_unique" ON "reservation_coupons" USING btree ("reservation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "coupons_code_unique" ON "coupons" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "coupons_reservation_unique" ON "coupons" USING btree ("reservation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "coupons_hold_unique" ON "coupons" USING btree ("hold_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_non_negative" CHECK ("payments"."amount_clp" >= 0);--> statement-breakpoint
ALTER TABLE "coupons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reservation_coupons" ENABLE ROW LEVEL SECURITY;
