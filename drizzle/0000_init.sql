CREATE TABLE "activity" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"who" text NOT NULL,
	"who_sub" text DEFAULT '' NOT NULL,
	"title" text NOT NULL,
	"sub" text DEFAULT '' NOT NULL,
	"short" text,
	"before" text,
	"after" text,
	"kind" text NOT NULL,
	"area" text NOT NULL,
	"tone" text,
	"entity" text,
	"entity_id" integer,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ago_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"site_id" integer NOT NULL,
	"on" date NOT NULL,
	"opening" double precision NOT NULL,
	"received" double precision DEFAULT 0 NOT NULL,
	"used" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ago_deliveries" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"tank_id" integer NOT NULL,
	"on" date NOT NULL,
	"litres" double precision NOT NULL,
	"waybill" text,
	"supplier" text NOT NULL,
	"short" double precision DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ago_dips" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"tank_id" integer NOT NULL,
	"on" date NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"litres" double precision NOT NULL,
	"records" double precision NOT NULL,
	"by" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "backload_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"backload_id" integer NOT NULL,
	"line" integer NOT NULL,
	"unit_no" text NOT NULL,
	"contents" text NOT NULL,
	"owner" text NOT NULL,
	"kg" integer NOT NULL,
	"reason" text NOT NULL,
	"quantity" double precision,
	"from_stock_id" integer,
	"to_stock_id" integer,
	"rental_id" integer,
	"outcome" text,
	"missing" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "backloads" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"number" text NOT NULL,
	"vessel" text NOT NULL,
	"waybill" text,
	"from_site_id" integer NOT NULL,
	"to_site_id" integer NOT NULL,
	"sail_on" date NOT NULL,
	"status" text DEFAULT 'packing' NOT NULL,
	"packed_by" text,
	"checked_by" text,
	"loaded_by" text,
	"signed_at" timestamp with time zone,
	"departed_at" timestamp with time zone,
	"due_at" timestamp with time zone,
	"received_at" timestamp with time zone,
	"received_by" text,
	"receiver" text
);
--> statement-breakpoint
CREATE TABLE "changes" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"action" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"result" jsonb
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"field" text NOT NULL,
	"currencies" jsonb DEFAULT '["USD","NGN"]'::jsonb NOT NULL,
	"fx_rate" double precision DEFAULT 1500 NOT NULL,
	"fx_changed_at" timestamp with time zone,
	"fx_changed_by" text,
	"ago_minimum" double precision DEFAULT 40000 NOT NULL,
	"warn_days" integer DEFAULT 3 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contractors" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"service" text NOT NULL,
	"contract_no" text NOT NULL,
	"contract_value" bigint DEFAULT 0 NOT NULL,
	"currency" text NOT NULL,
	"opening_certified" bigint DEFAULT 0 NOT NULL,
	"opening_paid" bigint DEFAULT 0 NOT NULL,
	"contact_name" text,
	"contact_role" text,
	"contact_email" text,
	"import_id" integer
);
--> statement-breakpoint
CREATE TABLE "deliveries" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"stock_id" integer,
	"site_id" integer,
	"label" text NOT NULL,
	"long_label" text NOT NULL,
	"quantity" double precision,
	"unit" text,
	"waybill" text,
	"supplier" text,
	"due_on" date NOT NULL,
	"status" text DEFAULT 'expected' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"bytes" bigint,
	"mime" text,
	"storage_key" text,
	"missing" boolean DEFAULT false NOT NULL,
	"belongs_label" text NOT NULL,
	"belongs_sub" text DEFAULT '' NOT NULL,
	"entity" text,
	"entity_id" integer,
	"contractor_id" integer,
	"added_by" text,
	"added_on" date,
	"expires_on" date,
	"visibility" text DEFAULT 'everyone' NOT NULL,
	"versions" integer DEFAULT 1 NOT NULL,
	"asked_at" timestamp with time zone,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "history" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"entity" text NOT NULL,
	"entity_id" integer NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"who" text NOT NULL,
	"text" text NOT NULL,
	"panel" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_matches" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"kind" text NOT NULL,
	"column" text NOT NULL,
	"field" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "imports" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"kind" text NOT NULL,
	"filename" text NOT NULL,
	"sheet" text NOT NULL,
	"columns" jsonb NOT NULL,
	"rows" jsonb NOT NULL,
	"mapping" jsonb NOT NULL,
	"matched" integer DEFAULT 0 NOT NULL,
	"date_order" text DEFAULT 'dmy' NOT NULL,
	"on_existing" text DEFAULT 'update' NOT NULL,
	"fixes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"result" jsonb
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"contractor_id" integer NOT NULL,
	"number" text,
	"period" text NOT NULL,
	"amount" bigint NOT NULL,
	"due_on" date NOT NULL,
	"reminded_on" date,
	"reminded_to" text
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer,
	"to" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"status" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"entity" text,
	"entity_id" integer
);
--> statement-breakpoint
CREATE TABLE "movements" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"stock_id" integer,
	"title" text NOT NULL,
	"movement" text NOT NULL,
	"note" text,
	"reference" text,
	"quantity" double precision NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"amount" bigint NOT NULL,
	"paid_on" date NOT NULL,
	"reference" text,
	"by_user_id" integer
);
--> statement-breakpoint
CREATE TABLE "rentals" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"contractor_id" integer NOT NULL,
	"site_id" integer,
	"serial" text NOT NULL,
	"waybill" text,
	"start_on" date NOT NULL,
	"end_on" date NOT NULL,
	"returned_on" date,
	"currency" text NOT NULL,
	"day_rate" bigint NOT NULL,
	"off_hire_asked_at" timestamp with time zone,
	"import_id" integer
);
--> statement-breakpoint
CREATE TABLE "report_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"report" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"by" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_schedules" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"report" text NOT NULL,
	"every" text NOT NULL,
	"time" text NOT NULL,
	"recipients" jsonb NOT NULL,
	"goes_to" text,
	"formats" jsonb NOT NULL,
	"next_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sign_in_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"port" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"unit" text DEFAULT 'off' NOT NULL,
	"serial" text DEFAULT '' NOT NULL,
	"site_id" integer NOT NULL,
	"on_hand" double precision DEFAULT 0 NOT NULL,
	"minimum" double precision DEFAULT 0 NOT NULL,
	"at_repair" double precision DEFAULT 0 NOT NULL,
	"counted_at" timestamp with time zone,
	"changed_at" timestamp with time zone,
	"changed_by" text,
	"change_note" text,
	"arrived_on" date,
	"import_id" integer
);
--> statement-breakpoint
CREATE TABLE "tanks" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"site_id" integer NOT NULL,
	"name" text NOT NULL,
	"capacity" double precision NOT NULL,
	"litres" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"stock_id" integer,
	"title" text NOT NULL,
	"assignee" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"done_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"site_id" integer,
	"status" text DEFAULT 'active' NOT NULL,
	"password_hash" text,
	"last_active_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"read_alerts" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_days" ADD CONSTRAINT "ago_days_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_days" ADD CONSTRAINT "ago_days_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_deliveries" ADD CONSTRAINT "ago_deliveries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_deliveries" ADD CONSTRAINT "ago_deliveries_tank_id_tanks_id_fk" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_dips" ADD CONSTRAINT "ago_dips_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_dips" ADD CONSTRAINT "ago_dips_tank_id_tanks_id_fk" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backload_lines" ADD CONSTRAINT "backload_lines_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backload_lines" ADD CONSTRAINT "backload_lines_backload_id_backloads_id_fk" FOREIGN KEY ("backload_id") REFERENCES "public"."backloads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backload_lines" ADD CONSTRAINT "backload_lines_from_stock_id_stock_id_fk" FOREIGN KEY ("from_stock_id") REFERENCES "public"."stock"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backload_lines" ADD CONSTRAINT "backload_lines_to_stock_id_stock_id_fk" FOREIGN KEY ("to_stock_id") REFERENCES "public"."stock"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backload_lines" ADD CONSTRAINT "backload_lines_rental_id_rentals_id_fk" FOREIGN KEY ("rental_id") REFERENCES "public"."rentals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backloads" ADD CONSTRAINT "backloads_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backloads" ADD CONSTRAINT "backloads_from_site_id_sites_id_fk" FOREIGN KEY ("from_site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backloads" ADD CONSTRAINT "backloads_to_site_id_sites_id_fk" FOREIGN KEY ("to_site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "changes" ADD CONSTRAINT "changes_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractors" ADD CONSTRAINT "contractors_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_stock_id_stock_id_fk" FOREIGN KEY ("stock_id") REFERENCES "public"."stock"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_contractor_id_contractors_id_fk" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history" ADD CONSTRAINT "history_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_matches" ADD CONSTRAINT "import_matches_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_contractor_id_contractors_id_fk" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_stock_id_stock_id_fk" FOREIGN KEY ("stock_id") REFERENCES "public"."stock"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_by_user_id_users_id_fk" FOREIGN KEY ("by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_contractor_id_contractors_id_fk" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_runs" ADD CONSTRAINT "report_runs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock" ADD CONSTRAINT "stock_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock" ADD CONSTRAINT "stock_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tanks" ADD CONSTRAINT "tanks_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tanks" ADD CONSTRAINT "tanks_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_stock_id_stock_id_fk" FOREIGN KEY ("stock_id") REFERENCES "public"."stock"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tokens" ADD CONSTRAINT "tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_company" ON "activity" USING btree ("company_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "ago_days_site_on" ON "ago_days" USING btree ("site_id","on");--> statement-breakpoint
CREATE INDEX "ago_deliveries_company" ON "ago_deliveries" USING btree ("company_id","on");--> statement-breakpoint
CREATE INDEX "ago_dips_company" ON "ago_dips" USING btree ("company_id","on");--> statement-breakpoint
CREATE INDEX "lines_backload" ON "backload_lines" USING btree ("backload_id");--> statement-breakpoint
CREATE INDEX "backloads_company" ON "backloads" USING btree ("company_id","sail_on");--> statement-breakpoint
CREATE INDEX "contractors_company" ON "contractors" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "deliveries_company" ON "deliveries" USING btree ("company_id","due_on");--> statement-breakpoint
CREATE INDEX "deliveries_stock" ON "deliveries" USING btree ("stock_id");--> statement-breakpoint
CREATE INDEX "files_company" ON "files" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "history_entity" ON "history" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "import_matches_column" ON "import_matches" USING btree ("company_id","kind","column");--> statement-breakpoint
CREATE INDEX "invoices_contractor" ON "invoices" USING btree ("contractor_id");--> statement-breakpoint
CREATE INDEX "movements_company" ON "movements" USING btree ("company_id","at");--> statement-breakpoint
CREATE INDEX "movements_stock" ON "movements" USING btree ("stock_id");--> statement-breakpoint
CREATE INDEX "payments_invoice" ON "payments" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "rentals_company" ON "rentals" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "rentals_contractor" ON "rentals" USING btree ("contractor_id");--> statement-breakpoint
CREATE INDEX "report_runs_company" ON "report_runs" USING btree ("company_id","at");--> statement-breakpoint
CREATE INDEX "attempts_email" ON "sign_in_attempts" USING btree ("email","at");--> statement-breakpoint
CREATE INDEX "sites_company" ON "sites" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "stock_company" ON "stock" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "stock_serial" ON "stock" USING btree ("company_id","serial");--> statement-breakpoint
CREATE INDEX "tanks_company" ON "tanks" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_company" ON "users" USING btree ("company_id");