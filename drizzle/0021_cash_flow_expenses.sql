CREATE TYPE "public"."cash_flow_category" AS ENUM('variable', 'fixed', 'financial');--> statement-breakpoint
CREATE TABLE "cash_flow_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "cash_flow_category" NOT NULL,
	"description" varchar(80) NOT NULL,
	"amount_clp" integer NOT NULL,
	"starts_month" date NOT NULL,
	"ends_month" date,
	"copied_from_id" uuid,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_flow_expenses_amount_positive" CHECK ("cash_flow_expenses"."amount_clp" > 0),
	CONSTRAINT "cash_flow_expenses_first_day_of_month" CHECK (extract(day from "cash_flow_expenses"."starts_month") = 1 AND ("cash_flow_expenses"."ends_month" IS NULL OR extract(day from "cash_flow_expenses"."ends_month") = 1)),
	CONSTRAINT "cash_flow_expenses_months_valid" CHECK ("cash_flow_expenses"."ends_month" >= "cash_flow_expenses"."starts_month"),
	CONSTRAINT "cash_flow_expenses_only_financial_repeats" CHECK ("cash_flow_expenses"."category" = 'financial' OR ("cash_flow_expenses"."ends_month" IS NOT NULL AND "cash_flow_expenses"."ends_month" = "cash_flow_expenses"."starts_month"))
);
--> statement-breakpoint
ALTER TABLE "cash_flow_expenses" ADD CONSTRAINT "cash_flow_expenses_copied_from_id_cash_flow_expenses_id_fk" FOREIGN KEY ("copied_from_id") REFERENCES "public"."cash_flow_expenses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_flow_expenses_months_idx" ON "cash_flow_expenses" USING btree ("starts_month","ends_month");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_flow_expenses_copy_unique" ON "cash_flow_expenses" USING btree ("copied_from_id","starts_month");--> statement-breakpoint
ALTER TABLE "cash_flow_expenses" ENABLE ROW LEVEL SECURITY;
