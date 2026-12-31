CREATE TABLE "cash_flow_carryovers" (
	"reservation_id" uuid PRIMARY KEY NOT NULL,
	"month" date NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_flow_carryovers_first_day_of_month" CHECK (extract(day from "cash_flow_carryovers"."month") = 1)
);
--> statement-breakpoint
ALTER TABLE "cash_flow_carryovers" ADD CONSTRAINT "cash_flow_carryovers_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_flow_carryovers_month_idx" ON "cash_flow_carryovers" USING btree ("month");--> statement-breakpoint
ALTER TABLE "cash_flow_carryovers" ENABLE ROW LEVEL SECURITY;
