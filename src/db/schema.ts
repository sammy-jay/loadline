import type { AlertKind } from "@/lib/alert-kinds";

type Index = { on: Record<string, 1 | -1>; unique?: true; /** Seconds after which MongoDB removes the record by itself. */ expires?: number };
export type Table<Row, Blank extends keyof Row = never> = { blank: Partial<Row>; indexes: Index[]; row?: Row; optional?: Blank };
/** One kind of record: what a field holds when nobody filled it in, and what is looked up often. */
const table = <Row extends { id: number | string }>() => <B extends Exclude<keyof Row, "id"> = never>(blank: Pick<Row, B>, indexes: Index[] = []): Table<Row, B> => ({ blank: blank as Partial<Row>, indexes });
const company = (more: Record<string, 1 | -1> = {}): Index => ({ on: { companyId: 1, ...more } });

/** Money is kept in whole cents or kobo. Days are text, such as "2026-12-28". Moments are dates. */
export type Company = { id: number; name: string; field: string; currencies: Currency[]; fxRate: number; fxChangedAt: Date | null; fxChangedBy: string | null; agoMinimum: number; warnDays: number; createdAt: Date; /** Set while the owner of Loadline has paused the company. Nobody in it can sign in then. */ pausedAt: Date | null; pausedWhy: string | null };
export type Site = {
  id: number; companyId: number; name: string;
  /** yard: on shore. field: where the work happens. */
  kind: "yard" | "field";
  /** What the vessel calls it, such as "Onne base". */
  port: string;
};
export type User = {
  id: number; companyId: number; name: string; email: string; role: Role; siteId: number | null; status: "active" | "invited" | "removed"; passwordHash: string | null; lastActiveAt: Date | null; removedAt: Date | null; readAlerts: string[];
  /** Empty until someone picks their own. Then the usual ones for the role are used. */
  emails: EmailChoice | null;
  /** The last day the morning summary went out. */
  summaryOn: string | null;
};
export type EmailChoice = { on: AlertKind[]; summary: "off" | "day" | "week"; at: string };
export type SessionRow = { id: string; userId: number; expiresAt: Date };
export type Token = { id: string; kind: "invite" | "reset"; userId: number; expiresAt: Date; usedAt: Date | null };
export type SignInAttempt = { id: number; email: string; at: Date };
export type Contractor = {
  id: number; companyId: number; name: string; shortName: string; service: string; contractNo: string; contractValue: number; currency: Currency;
  /** Certified and paid before Loadline was in use. */
  openingCertified: number; openingPaid: number;
  contactName: string | null; contactRole: string | null; contactEmail: string | null; importId: number | null;
};
export type Invoice = { id: number; companyId: number; contractorId: number; number: string | null; period: string; amount: number; dueOn: string; remindedOn: string | null; remindedTo: string | null };
export type Payment = { id: number; companyId: number; invoiceId: number; amount: number; paidOn: string; reference: string | null; byUserId: number | null };
export type Rental = {
  id: number; companyId: number; code: string; name: string; shortName: string; contractorId: number; siteId: number | null; serial: string; waybill: string | null; startOn: string; endOn: string; returnedOn: string | null;
  currency: Currency; dayRate: number; offHireAskedAt: Date | null; importId: number | null;
};
export type Stock = {
  id: number; companyId: number; code: string; name: string; shortName: string; unit: string; serial: string; siteId: number; onHand: number; minimum: number; atRepair: number;
  countedAt: Date | null; changedAt: Date | null; changedBy: string | null; changeNote: string | null; arrivedOn: string | null; importId: number | null;
};
export type Movement = {
  id: number; companyId: number; stockId: number | null; title: string; movement: string;
  /** Shown in the material's history. */
  note: string | null; reference: string | null; quantity: number; by: string; at: Date;
};
/** Stock on its way in, or already in. */
export type Delivery = {
  id: number; companyId: number; stockId: number | null; siteId: number | null;
  /** "Casing, 60" on the calendar, "Casing, 60 joints" where there is room. */
  label: string; longLabel: string; quantity: number | null; unit: string | null; waybill: string | null; supplier: string | null; dueOn: string; status: "expected" | "arrived" | "received";
};
/** `litres` is what the records say is in it. */
export type Tank = { id: number; companyId: number; siteId: number; name: string; capacity: number; litres: number };
export type AgoDayRow = { id: number; companyId: number; siteId: number; on: string; opening: number; received: number; used: number };
/** What AGO is used for: the columns of the daily sheet. Hidden ones are kept for old days but no longer offered. */
export type AgoServiceRow = { id: number; companyId: number; name: string; sort: number; hidden: boolean };
/** Litres one service used on one day. The day's total is kept in agoDays. */
export type AgoUseRow = { id: number; companyId: number; siteId: number; serviceId: number; on: string; litres: number; note: string | null; by: string };
/** `short` is the litres missing at the next dip. */
export type AgoDeliveryRow = { id: number; companyId: number; tankId: number; on: string; litres: number; waybill: string | null; supplier: string; short: number; status: "ok" | "short" | "queried" | "accepted" };
export type AgoDipRow = { id: number; companyId: number; tankId: number; on: string; at: Date; litres: number; records: number; by: string };
export type Backload = {
  id: number; companyId: number; number: string; vessel: string; waybill: string | null; fromSiteId: number; toSiteId: number; sailOn: string; status: BackloadStatus; packedBy: string | null; checkedBy: string | null; loadedBy: string | null;
  signedAt: Date | null; departedAt: Date | null; dueAt: Date | null; receivedAt: Date | null; receivedBy: string | null; receiver: string | null;
};
export type BackloadLine = {
  id: number; companyId: number; backloadId: number; line: number; unitNo: string; contents: string; owner: string; kg: number; reason: Reason; quantity: number | null;
  /** The stock record it leaves, and the one it joins on shore. */
  fromStockId: number | null; toStockId: number | null; rentalId: number | null;
  /** Fixed once the load is received. */
  outcome: string | null; missing: boolean;
};
export type FileRecord = {
  id: number; companyId: number; name: string; type: FileType;
  /** Empty until something is uploaded: a paper we are still waiting for. */
  bytes: number | null; mime: string | null; storageKey: string | null; missing: boolean;
  belongsLabel: string; belongsSub: string; entity: Entity | null; entityId: number | null; contractorId: number | null; addedBy: string | null; addedOn: string | null; expiresOn: string | null;
  visibility: "everyone" | "money"; versions: number; askedAt: Date | null; details: FileDetails; removedAt: Date | null;
};
export type Activity = {
  id: number; companyId: number; at: Date; who: string; whoSub: string; title: string; sub: string;
  /** One-line version for the Overview. */
  short: string | null; before: string | null; after: string | null; kind: ActivityKind; area: Area; tone: "red" | null; entity: Entity | null; entityId: number | null; detail: ActivityDetail;
};
/** What happened to one rental, contractor or other record. `panel`: shown in the side panel as well as in the full history. */
export type History = { id: number; companyId: number; entity: Entity; entityId: number; at: Date; who: string; text: string; panel: boolean };
/** Every email, sent or not. `kept`: no mailbox was connected at the time. */
export type Message = {
  id: number; companyId: number | null; to: string; subject: string; body: string; html: string | null; replyTo: string | null; attachments: { filename: string; content: Buffer }[] | null;
  status: "waiting" | "sending" | "sent" | "kept" | "failed"; at: Date; sentAt: Date | null; tries: number; nextAt: Date; error: string | null; entity: Entity | null; entityId: number | null;
  /** Files that came with it are dropped once it has failed for good, so it cannot be sent again as it was. */
  lostFiles: boolean;
  /** For a message from the contact page: when the owner dealt with it. */
  doneAt: Date | null;
};
export type Task = { id: number; companyId: number; stockId: number | null; title: string; assignee: string; createdAt: Date; doneAt: Date | null };
export type ReportRun = { id: number; companyId: number; report: ReportKey; at: Date; by: string };
export type ReportSchedule = { id: number; companyId: number; report: ReportKey; every: "monday" | "day" | "month"; time: string; recipients: string[]; goesTo: string | null; formats: ("PDF" | "Excel")[]; nextAt: Date };
export type Import = {
  id: number; companyId: number; kind: ImportKind; filename: string; sheet: string; columns: string[]; rows: string[][]; mapping: string[]; matched: number; dateOrder: "dmy" | "mdy" | "ymd"; onExisting: "update" | "skip" | "ask";
  fixes: Record<string, Record<string, string>>; status: "open" | "done" | "undone"; createdBy: string; createdAt: Date; finishedAt: Date | null; result: ImportResult | null;
};
export type ImportMatch = { id: number; companyId: number; kind: ImportKind; column: string; field: string };
/** Makes sure a change sent twice, as after a dropped connection, is applied once. */
export type Change = { id: string; companyId: number; action: string; at: Date; result: unknown };
/** One for each company, with the company's id. `rev` goes up with every change, which is how open pages know to read again. */
export type Pulse = { id: number; rev: number; by: number | null; who: string; entity: Entity | null; entityId: number | null; at: Date; /** The change alerts were last checked for, and when. */ checked: number; checkedAt: Date | null };
/** One for each open tab. It goes away by itself when the tab stops answering. */
export type Presence = { id: string; companyId: number; userId: number; name: string; at: Date; path: string; pop: string };
/** Something people may want an email about. `event`: it happened once. Otherwise it stays until the reason is gone. */
export type Alert = { id: number; companyId: number; key: string; kind: AlertKind; title: string; sub: string; href: string; tone: "red" | "yellow" | "blue"; siteId: number | null; event: boolean; by: number | null; at: Date; /** People who had an email about it. */ told: number[]; /** When the reason went away. If it comes back within a day, nobody hears about it twice. */ goneAt: Date | null };
export type Job = { id: string; until: Date };

/* The people who run Loadline itself. They are not in any company, and no company role reaches this. */
export type OwnerRow = { id: number; name: string; email: string; passwordHash: string; createdAt: Date; lastActiveAt: Date | null };
export type OwnerSession = { id: string; ownerId: number; expiresAt: Date };
/** Works once. Without an `ownerId` it makes a new owner, otherwise that owner chooses a new password. */
export type OwnerLink = { id: string; ownerId: number | null; name: string; email: string; expiresAt: Date; usedAt: Date | null };
/** Everything owners do. Lines stay when the company they are about is gone. */
export type OwnerLogRow = { id: number; at: Date; ownerId: number; who: string; title: string; sub: string; companyId: number | null };
/** A line shown at the top of every page, to one company or to all of them. */
export type Notice = { id: number; text: string; tone: "blue" | "yellow" | "red"; companyId: number | null; at: Date; by: string; until: Date | null; endedAt: Date | null };
/** What Loadline costs, and when it starts to cost that. There is one, called "plan". */
export type PlanRow = {
  id: string; /** For one company, for one month. */ ngn: number; /** Charged through Stripe instead of naira, when filled in. */ usd: number | null;
  trialDays: number; /** Days a company can still work after what it paid for has ended. */ graceDays: number;
  /** Nobody pays anything before this day. */
  startedOn: string | null;
  /** The price before the last change. Renewals keep the lower of the two for a week, so nobody is charged more without warning. */
  oldNgn: number | null; oldUsd: number | null; changedOn: string | null;
};
export type Provider = "paystack" | "stripe";
/** A card a company agreed to be charged on again. The code only works together with our own secret key. The number itself never comes here. */
export type Card = { provider: Provider; live: boolean; code: string; customer: string | null; email: string; name: string };
/** How a company pays for Loadline, with the company's id. */
export type Billing = {
  id: number; trialEndsOn: string | null; /** The last day that is paid for. */ paidUntil: string | null; /** The day of the month a new month starts on. */ day: number | null;
  /** This company never pays. */
  free: boolean; card: Card | null; /** Reminders that went out for the current end. */ told: string[];
};
/** One payment to Loadline, or a try at one. It stays when the company goes, because the money did change hands. */
export type Charge = {
  id: number; companyId: number; company: string; /** What the provider knows it by. */ reference: string; /** Makes sure the same renewal is never started twice. */ key: string;
  provider: Provider | "manual"; kind: "checkout" | "renewal" | "manual"; live: boolean; amount: number; currency: Currency; months: number; /** The payer agreed to monthly renewal. */ auto: boolean;
  /** lapsed: a payment page nobody finished. failed: a card that was turned down, or a payment that does not add up. */
  status: "open" | "paid" | "failed" | "lapsed" | "refunded"; at: Date; by: string; email: string; paidAt: Date | null; how: string | null; error: string | null;
  /** What it paid for. */
  from: string | null; until: string | null;
  /** The provider's own numbers of the payment page, the payment and, for a renewal, the customer. */
  pageId: string | null; paymentId: string | null; customer: string | null;
  looks: number; lookAt: Date | null; refunded: number; refunds: string[]; disputed: boolean; note: string | null;
};
/** What owners wrote down about a company, with the company's id. The company never sees it. */
export type ClientNote = { id: number; note: string; by: string; at: Date };

const DAY = 86400;
export const tables = {
  companies: table<Company>()({ currencies: ["USD", "NGN"], fxRate: 1500, fxChangedAt: null, fxChangedBy: null, agoMinimum: 40000, warnDays: 3, pausedAt: null, pausedWhy: null }),
  sites: table<Site>()({}, [company()]),
  users: table<User>()({ siteId: null, status: "active", passwordHash: null, lastActiveAt: null, removedAt: null, readAlerts: [], emails: null, summaryOn: null }, [{ on: { email: 1 }, unique: true }, company()]),
  sessions: table<SessionRow>()({}, [{ on: { userId: 1 } }, { on: { expiresAt: 1 }, expires: 0 }]),
  tokens: table<Token>()({ usedAt: null }, [{ on: { userId: 1 } }, { on: { expiresAt: 1 }, expires: 30 * DAY }]),
  signInAttempts: table<SignInAttempt>()({}, [{ on: { email: 1, at: 1 } }, { on: { at: 1 }, expires: DAY }]),
  contractors: table<Contractor>()({ contractValue: 0, openingCertified: 0, openingPaid: 0, contactName: null, contactRole: null, contactEmail: null, importId: null }, [company()]),
  invoices: table<Invoice>()({ number: null, remindedOn: null, remindedTo: null }, [company(), { on: { contractorId: 1 } }]),
  payments: table<Payment>()({ reference: null, byUserId: null }, [company(), { on: { invoiceId: 1 } }]),
  rentals: table<Rental>()({ siteId: null, waybill: null, returnedOn: null, offHireAskedAt: null, importId: null }, [{ on: { companyId: 1, code: 1 }, unique: true }, { on: { contractorId: 1 } }]),
  stock: table<Stock>()({ unit: "off", serial: "", onHand: 0, minimum: 0, atRepair: 0, countedAt: null, changedAt: null, changedBy: null, changeNote: null, arrivedOn: null, importId: null }, [{ on: { companyId: 1, code: 1 }, unique: true }, company({ siteId: 1 })]),
  movements: table<Movement>()({ stockId: null, note: null, reference: null }, [company({ at: -1 }), { on: { stockId: 1 } }]),
  deliveries: table<Delivery>()({ stockId: null, siteId: null, quantity: null, unit: null, waybill: null, supplier: null, status: "expected" }, [company({ dueOn: 1 })]),
  tanks: table<Tank>()({ litres: 0 }, [company()]),
  agoDays: table<AgoDayRow>()({ received: 0, used: 0 }, [{ on: { siteId: 1, on: 1 }, unique: true }, company({ on: 1 })]),
  agoServices: table<AgoServiceRow>()({ sort: 0, hidden: false }, [{ on: { companyId: 1, name: 1 }, unique: true }]),
  agoUses: table<AgoUseRow>()({ note: null }, [{ on: { siteId: 1, on: 1, serviceId: 1 }, unique: true }, company({ on: 1 })]),
  agoDeliveries: table<AgoDeliveryRow>()({ waybill: null, short: 0, status: "ok" }, [company({ on: 1 })]),
  agoDips: table<AgoDipRow>()({}, [company({ on: 1 })]),
  backloads: table<Backload>()({ waybill: null, status: "packing", packedBy: null, checkedBy: null, loadedBy: null, signedAt: null, departedAt: null, dueAt: null, receivedAt: null, receivedBy: null, receiver: null }, [{ on: { companyId: 1, number: 1 }, unique: true }]),
  backloadLines: table<BackloadLine>()({ quantity: null, fromStockId: null, toStockId: null, rentalId: null, outcome: null, missing: false }, [company(), { on: { backloadId: 1 } }]),
  files: table<FileRecord>()({ bytes: null, mime: null, storageKey: null, missing: false, belongsSub: "", entity: null, entityId: null, contractorId: null, addedBy: null, addedOn: null, expiresOn: null, visibility: "everyone", versions: 1, askedAt: null, details: {}, removedAt: null }, [company()]),
  activity: table<Activity>()({ whoSub: "", sub: "", short: null, before: null, after: null, tone: null, entity: null, entityId: null, detail: {} }, [company({ at: -1 }), company({ entity: 1, entityId: 1 }), { on: { at: -1 } }]),
  history: table<History>()({ panel: true }, [company({ entity: 1, entityId: 1 })]),
  messages: table<Message>()({ companyId: null, html: null, replyTo: null, attachments: null, sentAt: null, tries: 0, error: null, entity: null, entityId: null, lostFiles: false, doneAt: null }, [{ on: { status: 1, nextAt: 1 } }, company({ at: -1 }), { on: { at: 1 }, expires: 180 * DAY }]),
  tasks: table<Task>()({ stockId: null, doneAt: null }, [company()]),
  reportRuns: table<ReportRun>()({}, [company({ at: -1 })]),
  reportSchedules: table<ReportSchedule>()({ goesTo: null }, [company(), { on: { nextAt: 1 } }]),
  imports: table<Import>()({ matched: 0, dateOrder: "dmy", onExisting: "update", fixes: {}, status: "open", finishedAt: null, result: null }, [company()]),
  importMatches: table<ImportMatch>()({}, [{ on: { companyId: 1, kind: 1, column: 1 }, unique: true }]),
  changes: table<Change>()({ result: null }, [{ on: { at: 1 }, expires: 120 * DAY }]),
  pulse: table<Pulse>()({ rev: 0, by: null, who: "", entity: null, entityId: null, checked: -1, checkedAt: null }),
  presence: table<Presence>()({ path: "", pop: "" }, [company(), { on: { at: 1 }, expires: 120 }]),
  alerts: table<Alert>()({ siteId: null, event: false, by: null, told: [], goneAt: null }, [{ on: { companyId: 1, key: 1 }, unique: true }, { on: { at: 1 } }]),
  jobs: table<Job>()({ until: new Date(0) }),
  owners: table<OwnerRow>()({ lastActiveAt: null }, [{ on: { email: 1 }, unique: true }]),
  ownerSessions: table<OwnerSession>()({}, [{ on: { ownerId: 1 } }, { on: { expiresAt: 1 }, expires: 0 }]),
  ownerLinks: table<OwnerLink>()({ ownerId: null, name: "", email: "", usedAt: null }, [{ on: { expiresAt: 1 }, expires: 30 * DAY }]),
  ownerLog: table<OwnerLogRow>()({ sub: "", companyId: null }, [{ on: { at: -1 } }, company({ at: -1 })]),
  notices: table<Notice>()({ companyId: null, until: null, endedAt: null }, [company()]),
  plan: table<PlanRow>()({ ngn: 6000000, usd: null, trialDays: 14, graceDays: 7, startedOn: null, oldNgn: null, oldUsd: null, changedOn: null }),
  billing: table<Billing>()({ trialEndsOn: null, paidUntil: null, day: null, free: false, card: null, told: [] }),
  charges: table<Charge>()({ live: true, months: 1, auto: false, status: "open", email: "", paidAt: null, how: null, error: null, from: null, until: null, pageId: null, paymentId: null, customer: null, looks: 0, lookAt: null, refunded: 0, refunds: [], disputed: false, note: null }, [{ on: { key: 1 }, unique: true }, { on: { reference: 1 }, unique: true }, company({ at: -1 }), { on: { status: 1, lookAt: 1 } }, { on: { paymentId: 1 } }]),
  clientNotes: table<ClientNote>()({ note: "" }),
};
export type Tables = typeof tables;
export type TableName = keyof Tables;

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
export type FileDetails = { waybill?: string; supplier?: string; sent?: number };
export type ImportResult = {
  added: number; updated: number; left: number;
  places: { name: string; added: number; updated: number; low: number }[];
  addedIds: number[];
  before: { id: number; values: Record<string, unknown> }[];
};
