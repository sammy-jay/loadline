import { pgTable, serial, integer, text, boolean, bigint, doublePrecision, date, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";

const company = () => integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" });
/** Money is kept in whole cents or kobo. */
const money = (name: string) => bigint(name, { mode: "number" });
const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const day = (name: string) => date(name, { mode: "string" });

export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  field: text("field").notNull(),
  currencies: jsonb("currencies").$type<Currency[]>().notNull().default(["USD", "NGN"]),
  fxRate: doublePrecision("fx_rate").notNull().default(1500),
  fxChangedAt: at("fx_changed_at"),
  fxChangedBy: text("fx_changed_by"),
  agoMinimum: doublePrecision("ago_minimum").notNull().default(40000),
  warnDays: integer("warn_days").notNull().default(3),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const sites = pgTable("sites", {
  id: serial("id").primaryKey(),
  companyId: company(),
  name: text("name").notNull(),
  /** yard: on shore. field: where the work happens. */
  kind: text("kind").$type<"yard" | "field">().notNull(),
  /** What the vessel calls it, such as "Onne base". */
  port: text("port").notNull(),
}, (t) => [index("sites_company").on(t.companyId)]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  companyId: company(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role").$type<Role>().notNull(),
  siteId: integer("site_id").references(() => sites.id, { onDelete: "set null" }),
  status: text("status").$type<"active" | "invited" | "removed">().notNull().default("active"),
  passwordHash: text("password_hash"),
  lastActiveAt: at("last_active_at"),
  removedAt: at("removed_at"),
  readAlerts: jsonb("read_alerts").$type<string[]>().notNull().default([]),
}, (t) => [uniqueIndex("users_email").on(t.email), index("users_company").on(t.companyId)]);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
});

export const tokens = pgTable("tokens", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<"invite" | "reset">().notNull(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
  usedAt: at("used_at"),
});

export const signInAttempts = pgTable("sign_in_attempts", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  at: at("at").notNull().defaultNow(),
}, (t) => [index("attempts_email").on(t.email, t.at)]);

export const contractors = pgTable("contractors", {
  id: serial("id").primaryKey(),
  companyId: company(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  service: text("service").notNull(),
  contractNo: text("contract_no").notNull(),
  contractValue: money("contract_value").notNull().default(0),
  currency: text("currency").$type<Currency>().notNull(),
  /** Certified and paid before Loadline was in use. */
  openingCertified: money("opening_certified").notNull().default(0),
  openingPaid: money("opening_paid").notNull().default(0),
  contactName: text("contact_name"),
  contactRole: text("contact_role"),
  contactEmail: text("contact_email"),
  importId: integer("import_id"),
}, (t) => [index("contractors_company").on(t.companyId)]);

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  companyId: company(),
  contractorId: integer("contractor_id").notNull().references(() => contractors.id, { onDelete: "cascade" }),
  number: text("number"),
  period: text("period").notNull(),
  amount: money("amount").notNull(),
  dueOn: day("due_on").notNull(),
  remindedOn: day("reminded_on"),
  remindedTo: text("reminded_to"),
}, (t) => [index("invoices_contractor").on(t.contractorId)]);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  companyId: company(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  amount: money("amount").notNull(),
  paidOn: day("paid_on").notNull(),
  reference: text("reference"),
  byUserId: integer("by_user_id").references(() => users.id),
}, (t) => [index("payments_invoice").on(t.invoiceId)]);

export const rentals = pgTable("rentals", {
  id: serial("id").primaryKey(),
  companyId: company(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  contractorId: integer("contractor_id").notNull().references(() => contractors.id),
  siteId: integer("site_id").references(() => sites.id),
  serial: text("serial").notNull(),
  waybill: text("waybill"),
  startOn: day("start_on").notNull(),
  endOn: day("end_on").notNull(),
  returnedOn: day("returned_on"),
  currency: text("currency").$type<Currency>().notNull(),
  dayRate: money("day_rate").notNull(),
  offHireAskedAt: at("off_hire_asked_at"),
  importId: integer("import_id"),
}, (t) => [index("rentals_company").on(t.companyId), index("rentals_contractor").on(t.contractorId)]);

export const stock = pgTable("stock", {
  id: serial("id").primaryKey(),
  companyId: company(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  unit: text("unit").notNull().default("off"),
  serial: text("serial").notNull().default(""),
  siteId: integer("site_id").notNull().references(() => sites.id),
  onHand: doublePrecision("on_hand").notNull().default(0),
  minimum: doublePrecision("minimum").notNull().default(0),
  atRepair: doublePrecision("at_repair").notNull().default(0),
  countedAt: at("counted_at"),
  changedAt: at("changed_at"),
  changedBy: text("changed_by"),
  changeNote: text("change_note"),
  arrivedOn: day("arrived_on"),
  importId: integer("import_id"),
}, (t) => [index("stock_company").on(t.companyId), index("stock_serial").on(t.companyId, t.serial)]);

export const movements = pgTable("movements", {
  id: serial("id").primaryKey(),
  companyId: company(),
  stockId: integer("stock_id").references(() => stock.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  movement: text("movement").notNull(),
  /** Shown in the material's history. */
  note: text("note"),
  reference: text("reference"),
  quantity: doublePrecision("quantity").notNull(),
  by: text("by").notNull(),
  at: at("at").notNull(),
}, (t) => [index("movements_company").on(t.companyId, t.at), index("movements_stock").on(t.stockId)]);

/** Stock on its way in, or already in. */
export const deliveries = pgTable("deliveries", {
  id: serial("id").primaryKey(),
  companyId: company(),
  stockId: integer("stock_id").references(() => stock.id, { onDelete: "set null" }),
  siteId: integer("site_id").references(() => sites.id),
  /** "Casing, 60" on the calendar, "Casing, 60 joints" where there is room. */
  label: text("label").notNull(),
  longLabel: text("long_label").notNull(),
  quantity: doublePrecision("quantity"),
  unit: text("unit"),
  waybill: text("waybill"),
  supplier: text("supplier"),
  dueOn: day("due_on").notNull(),
  status: text("status").$type<"expected" | "arrived" | "received">().notNull().default("expected"),
}, (t) => [index("deliveries_company").on(t.companyId, t.dueOn), index("deliveries_stock").on(t.stockId)]);

export const tanks = pgTable("tanks", {
  id: serial("id").primaryKey(),
  companyId: company(),
  siteId: integer("site_id").notNull().references(() => sites.id),
  name: text("name").notNull(),
  capacity: doublePrecision("capacity").notNull(),
  /** Litres according to the records. */
  litres: doublePrecision("litres").notNull().default(0),
}, (t) => [index("tanks_company").on(t.companyId)]);

export const agoDays = pgTable("ago_days", {
  id: serial("id").primaryKey(),
  companyId: company(),
  siteId: integer("site_id").notNull().references(() => sites.id),
  on: day("on").notNull(),
  opening: doublePrecision("opening").notNull(),
  received: doublePrecision("received").notNull().default(0),
  used: doublePrecision("used").notNull().default(0),
}, (t) => [uniqueIndex("ago_days_site_on").on(t.siteId, t.on)]);

/** What AGO is used for. These are the columns of the daily sheet. */
export const agoServices = pgTable("ago_services", {
  id: serial("id").primaryKey(),
  companyId: company(),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
  /** Kept for old days but no longer offered. */
  hidden: boolean("hidden").notNull().default(false),
}, (t) => [uniqueIndex("ago_services_name").on(t.companyId, t.name)]);

/** Litres one service used on one day. The day's total is kept in ago_days. */
export const agoUses = pgTable("ago_uses", {
  id: serial("id").primaryKey(),
  companyId: company(),
  siteId: integer("site_id").notNull().references(() => sites.id),
  serviceId: integer("service_id").notNull().references(() => agoServices.id),
  on: day("on").notNull(),
  litres: doublePrecision("litres").notNull(),
  note: text("note"),
  by: text("by").notNull(),
}, (t) => [uniqueIndex("ago_uses_cell").on(t.siteId, t.on, t.serviceId), index("ago_uses_company").on(t.companyId, t.on)]);

export const agoDeliveries = pgTable("ago_deliveries", {
  id: serial("id").primaryKey(),
  companyId: company(),
  tankId: integer("tank_id").notNull().references(() => tanks.id),
  on: day("on").notNull(),
  litres: doublePrecision("litres").notNull(),
  waybill: text("waybill"),
  supplier: text("supplier").notNull(),
  /** Litres missing at the next dip. */
  short: doublePrecision("short").notNull().default(0),
  status: text("status").$type<"ok" | "short" | "queried" | "accepted">().notNull().default("ok"),
}, (t) => [index("ago_deliveries_company").on(t.companyId, t.on)]);

export const agoDips = pgTable("ago_dips", {
  id: serial("id").primaryKey(),
  companyId: company(),
  tankId: integer("tank_id").notNull().references(() => tanks.id),
  on: day("on").notNull(),
  at: at("at").notNull(),
  litres: doublePrecision("litres").notNull(),
  records: doublePrecision("records").notNull(),
  by: text("by").notNull(),
}, (t) => [index("ago_dips_company").on(t.companyId, t.on)]);

export const backloads = pgTable("backloads", {
  id: serial("id").primaryKey(),
  companyId: company(),
  number: text("number").notNull(),
  vessel: text("vessel").notNull(),
  waybill: text("waybill"),
  fromSiteId: integer("from_site_id").notNull().references(() => sites.id),
  toSiteId: integer("to_site_id").notNull().references(() => sites.id),
  sailOn: day("sail_on").notNull(),
  status: text("status").$type<BackloadStatus>().notNull().default("packing"),
  packedBy: text("packed_by"),
  checkedBy: text("checked_by"),
  loadedBy: text("loaded_by"),
  signedAt: at("signed_at"),
  departedAt: at("departed_at"),
  dueAt: at("due_at"),
  receivedAt: at("received_at"),
  receivedBy: text("received_by"),
  receiver: text("receiver"),
}, (t) => [index("backloads_company").on(t.companyId, t.sailOn)]);

export const backloadLines = pgTable("backload_lines", {
  id: serial("id").primaryKey(),
  companyId: company(),
  backloadId: integer("backload_id").notNull().references(() => backloads.id, { onDelete: "cascade" }),
  line: integer("line").notNull(),
  unitNo: text("unit_no").notNull(),
  contents: text("contents").notNull(),
  owner: text("owner").notNull(),
  kg: integer("kg").notNull(),
  reason: text("reason").$type<Reason>().notNull(),
  quantity: doublePrecision("quantity"),
  /** The stock record it leaves, and the one it joins on shore. */
  fromStockId: integer("from_stock_id").references(() => stock.id, { onDelete: "set null" }),
  toStockId: integer("to_stock_id").references(() => stock.id, { onDelete: "set null" }),
  rentalId: integer("rental_id").references(() => rentals.id, { onDelete: "set null" }),
  /** Fixed once the load is received. */
  outcome: text("outcome"),
  missing: boolean("missing").notNull().default(false),
}, (t) => [index("lines_backload").on(t.backloadId)]);

export const files = pgTable("files", {
  id: serial("id").primaryKey(),
  companyId: company(),
  name: text("name").notNull(),
  type: text("type").$type<FileType>().notNull(),
  /** Empty until something is uploaded: a paper we are still waiting for. */
  bytes: bigint("bytes", { mode: "number" }),
  mime: text("mime"),
  storageKey: text("storage_key"),
  missing: boolean("missing").notNull().default(false),
  belongsLabel: text("belongs_label").notNull(),
  belongsSub: text("belongs_sub").notNull().default(""),
  entity: text("entity").$type<Entity>(),
  entityId: integer("entity_id"),
  contractorId: integer("contractor_id").references(() => contractors.id, { onDelete: "set null" }),
  addedBy: text("added_by"),
  addedOn: day("added_on"),
  expiresOn: day("expires_on"),
  visibility: text("visibility").$type<"everyone" | "money">().notNull().default("everyone"),
  versions: integer("versions").notNull().default(1),
  askedAt: at("asked_at"),
  details: jsonb("details").$type<FileDetails>().notNull().default({}),
  removedAt: at("removed_at"),
}, (t) => [index("files_company").on(t.companyId)]);

export const activity = pgTable("activity", {
  id: serial("id").primaryKey(),
  companyId: company(),
  at: at("at").notNull(),
  who: text("who").notNull(),
  whoSub: text("who_sub").notNull().default(""),
  title: text("title").notNull(),
  sub: text("sub").notNull().default(""),
  /** One-line version for the Overview. */
  short: text("short"),
  before: text("before"),
  after: text("after"),
  kind: text("kind").$type<ActivityKind>().notNull(),
  area: text("area").$type<Area>().notNull(),
  tone: text("tone").$type<"red">(),
  entity: text("entity").$type<Entity>(),
  entityId: integer("entity_id"),
  detail: jsonb("detail").$type<ActivityDetail>().notNull().default({}),
}, (t) => [index("activity_company").on(t.companyId, t.at)]);

/** What happened to one rental, contractor or other record. */
export const history = pgTable("history", {
  id: serial("id").primaryKey(),
  companyId: company(),
  entity: text("entity").$type<Entity>().notNull(),
  entityId: integer("entity_id").notNull(),
  at: at("at").notNull(),
  who: text("who").notNull(),
  text: text("text").notNull(),
  /** Shown in the side panel as well as in the full history. */
  panel: boolean("panel").notNull().default(true),
}, (t) => [index("history_entity").on(t.entity, t.entityId)]);

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id, { onDelete: "cascade" }),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").$type<"sent" | "kept" | "failed">().notNull(),
  at: at("at").notNull(),
  entity: text("entity").$type<Entity>(),
  entityId: integer("entity_id"),
});

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  companyId: company(),
  stockId: integer("stock_id").references(() => stock.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  assignee: text("assignee").notNull(),
  createdAt: at("created_at").notNull(),
  doneAt: at("done_at"),
});

export const reportRuns = pgTable("report_runs", {
  id: serial("id").primaryKey(),
  companyId: company(),
  report: text("report").$type<ReportKey>().notNull(),
  at: at("at").notNull(),
  by: text("by").notNull(),
}, (t) => [index("report_runs_company").on(t.companyId, t.at)]);

export const reportSchedules = pgTable("report_schedules", {
  id: serial("id").primaryKey(),
  companyId: company(),
  report: text("report").$type<ReportKey>().notNull(),
  every: text("every").$type<"monday" | "day" | "month">().notNull(),
  time: text("time").notNull(),
  recipients: jsonb("recipients").$type<string[]>().notNull(),
  goesTo: text("goes_to"),
  formats: jsonb("formats").$type<("PDF" | "Excel")[]>().notNull(),
  nextAt: at("next_at").notNull(),
});

export const imports = pgTable("imports", {
  id: serial("id").primaryKey(),
  companyId: company(),
  kind: text("kind").$type<ImportKind>().notNull(),
  filename: text("filename").notNull(),
  sheet: text("sheet").notNull(),
  columns: jsonb("columns").$type<string[]>().notNull(),
  rows: jsonb("rows").$type<string[][]>().notNull(),
  mapping: jsonb("mapping").$type<string[]>().notNull(),
  matched: integer("matched").notNull().default(0),
  dateOrder: text("date_order").$type<"dmy" | "mdy" | "ymd">().notNull().default("dmy"),
  onExisting: text("on_existing").$type<"update" | "skip" | "ask">().notNull().default("update"),
  fixes: jsonb("fixes").$type<Record<string, Record<string, string>>>().notNull().default({}),
  status: text("status").$type<"open" | "done" | "undone">().notNull().default("open"),
  createdBy: text("created_by").notNull(),
  createdAt: at("created_at").notNull(),
  finishedAt: at("finished_at"),
  result: jsonb("result").$type<ImportResult>(),
});

export const importMatches = pgTable("import_matches", {
  id: serial("id").primaryKey(),
  companyId: company(),
  kind: text("kind").$type<ImportKind>().notNull(),
  column: text("column").notNull(),
  field: text("field").notNull(),
}, (t) => [uniqueIndex("import_matches_column").on(t.companyId, t.kind, t.column)]);

/** Makes sure a change sent twice, as after a dropped connection, is applied once. */
export const changes = pgTable("changes", {
  id: text("id").primaryKey(),
  companyId: company(),
  action: text("action").notNull(),
  at: at("at").notNull(),
  result: jsonb("result"),
});

export type Currency = "USD" | "NGN";
export type Role = "Super admin" | "Manager" | "Finance" | "Materials" | "Field" | "Viewer";
export type BackloadStatus = "packing" | "checked" | "loaded" | "sailing" | "received";
export type Reason = "Waste" | "Return" | "Repair" | "Off-hire";
export type FileType = "Waybill" | "Photo" | "Certificate" | "Invoice";
export type Entity = "rental" | "contractor" | "invoice" | "stock" | "backload" | "ago" | "file" | "user" | "settings" | "import";
export type ActivityKind = "added" | "changed" | "removed" | "signin" | "automatic";
export type Area = "Rentals" | "Inventory" | "AGO tracker" | "Backload" | "Payments" | "Team" | "Files" | "Settings" | "Reports" | "Contractors";
export type ReportKey = "monthly" | "rentals" | "statement" | "stock" | "ago" | "backload";
export type ImportKind = "inventory" | "rentals" | "contractors";
export type ActivityDetail = {
  rows?: { what: string; before: string; after: string }[];
  recordSub?: string;
  reason?: string;
  /** Enough to put the old value back. */
  undo?: { action: string; payload: Record<string, unknown>; label: string };
};
export type FileDetails = {
  waybill?: string;
  supplier?: string;
  sentLabel?: string;
  sent?: number;
  unit?: string;
  from?: string;
  to?: string;
  base?: string;
  date?: string;
  items?: { item: string; unit: string; sent: number; flag?: boolean }[];
  receivedNote?: string;
};
export type ImportResult = {
  added: number; updated: number; left: number;
  places: { name: string; added: number; updated: number; low: number }[];
  addedIds: number[];
  before: { id: number; values: Record<string, unknown> }[];
};
