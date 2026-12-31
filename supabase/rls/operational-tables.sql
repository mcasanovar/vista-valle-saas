-- Declarative artifact only. Apply and verify in the production-readiness workflow.
--
-- Scope (harden-admin-authentication, task 13.5): this protects direct
-- access to these tables through Supabase's public anon/authenticated
-- keys only. The application itself reaches Postgres through a direct
-- connection (DATABASE_URL) under a role that is not `anon` or
-- `authenticated` and is not subject to these policies — whether that
-- role also has `rolbypassrls` is a fact about the hosted project's
-- configuration, not about this file (see task 10.4). This artifact is
-- not a second authorization layer behind the application: the
-- application's own session/allowlist checks
-- (`src/infrastructure/auth/authorization.ts`) are the only control on
-- that path.
alter table public.rooms enable row level security;
alter table public.room_images enable row level security;
alter table public.amenities enable row level security;
alter table public.room_amenities enable row level security;
alter table public.guests enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_items enable row level security;
alter table public.reservation_holds enable row level security;
alter table public.room_blocks enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.channel_sync_tasks enable row level security;
alter table public.channel_connections enable row level security;
alter table public.audit_events enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.company_quotation_breakfast_catalog enable row level security;
alter table public.assistant_interactions enable row level security;
alter table public.operational_alerts enable row level security;
alter table public.company_quotations enable row level security;
alter table public.company_quotation_lines enable row level security;
alter table public.room_occupancy_prices enable row level security;
alter table public.payment_method_settings enable row level security;
alter table public.reservation_hold_items enable row level security;
alter table public.channel_platform_pauses enable row level security;
alter table public.assistant_threads enable row level security;
alter table public.assistant_messages enable row level security;
alter table public.assistant_memory_facts enable row level security;
alter table public.coupons enable row level security;
alter table public.reservation_coupons enable row level security;
alter table public.cash_flow_expenses enable row level security;
alter table public.cash_flow_vat_amounts enable row level security;
alter table public.cash_flow_carryovers enable row level security;

alter table public.rooms force row level security;
alter table public.room_images force row level security;
alter table public.amenities force row level security;
alter table public.room_amenities force row level security;
alter table public.guests force row level security;
alter table public.reservations force row level security;
alter table public.reservation_items force row level security;
alter table public.reservation_holds force row level security;
alter table public.room_blocks force row level security;
alter table public.payments force row level security;
alter table public.payment_events force row level security;
alter table public.channel_sync_tasks force row level security;
alter table public.channel_connections force row level security;
alter table public.audit_events force row level security;
alter table public.notification_outbox force row level security;
alter table public.company_quotation_breakfast_catalog force row level security;
alter table public.assistant_interactions force row level security;
alter table public.operational_alerts force row level security;
alter table public.company_quotations force row level security;
alter table public.company_quotation_lines force row level security;
alter table public.room_occupancy_prices force row level security;
alter table public.payment_method_settings force row level security;
alter table public.reservation_hold_items force row level security;
alter table public.channel_platform_pauses force row level security;
alter table public.assistant_threads force row level security;
alter table public.assistant_messages force row level security;
alter table public.assistant_memory_facts force row level security;
alter table public.coupons force row level security;
alter table public.reservation_coupons force row level security;
alter table public.cash_flow_expenses force row level security;
alter table public.cash_flow_vat_amounts force row level security;
alter table public.cash_flow_carryovers force row level security;

revoke all privileges on table public.rooms, public.room_images, public.amenities, public.room_amenities, public.guests, public.reservations, public.reservation_items, public.reservation_holds, public.room_blocks, public.payments, public.payment_events, public.channel_sync_tasks, public.channel_connections, public.audit_events, public.notification_outbox, public.company_quotation_breakfast_catalog, public.assistant_interactions, public.operational_alerts, public.company_quotations, public.company_quotation_lines, public.room_occupancy_prices, public.payment_method_settings, public.reservation_hold_items, public.channel_platform_pauses, public.assistant_threads, public.assistant_messages, public.assistant_memory_facts, public.coupons, public.reservation_coupons, public.cash_flow_expenses, public.cash_flow_vat_amounts, public.cash_flow_carryovers from anon, authenticated;
