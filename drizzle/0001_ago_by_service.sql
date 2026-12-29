CREATE TABLE "ago_services" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ago_uses" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"site_id" integer NOT NULL,
	"service_id" integer NOT NULL,
	"on" date NOT NULL,
	"litres" double precision NOT NULL,
	"note" text,
	"by" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ago_services" ADD CONSTRAINT "ago_services_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_uses" ADD CONSTRAINT "ago_uses_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_uses" ADD CONSTRAINT "ago_uses_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ago_uses" ADD CONSTRAINT "ago_uses_service_id_ago_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."ago_services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ago_services_name" ON "ago_services" USING btree ("company_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "ago_uses_cell" ON "ago_uses" USING btree ("site_id","on","service_id");--> statement-breakpoint
CREATE INDEX "ago_uses_company" ON "ago_uses" USING btree ("company_id","on");--> statement-breakpoint
INSERT INTO "ago_services" ("company_id", "name", "sort") SELECT c."id", s."name", s."sort" FROM "companies" c CROSS JOIN (VALUES ('Rig generator', 0), ('Rentals', 1), ('Cranes', 2), ('Company trucks', 3), ('Cleaning', 4), ('Camp', 5)) AS s("name", "sort");
