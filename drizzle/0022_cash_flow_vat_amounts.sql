CREATE TABLE "cash_flow_vat_amounts" (
	"month" date PRIMARY KEY NOT NULL,
	"amount_clp" integer NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_flow_vat_amounts_amount_non_negative" CHECK ("cash_flow_vat_amounts"."amount_clp" >= 0),
	CONSTRAINT "cash_flow_vat_amounts_first_day_of_month" CHECK (extract(day from "cash_flow_vat_amounts"."month") = 1)
);
--> statement-breakpoint
ALTER TABLE "cash_flow_vat_amounts" ENABLE ROW LEVEL SECURITY;
