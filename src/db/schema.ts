import type { AlertKind } from "@/lib/alert-kinds";
import type { DayMark, RateChange } from "@/lib/hire";

type Index = { on: Record<string, 1 | -1>; unique?: true; /** Seconds after which MongoDB removes the record by itself. */ expires?: number };
export type Table<Row, Blank extends keyof Row = never> = { blank: Partial<Row>; indexes: Index[]; row?: Row; optional?: Blank };
/** One kind of record: what a field holds when nobody filled it in, and what is looked up often. */
const table = <Row extends { id: number | string }>() => <B extends Exclude<keyof Row, "id"> = never>(blank: Pick<Row, B>, indexes: Index[] = []): Table<Row, B> => ({ blank: blank as Partial<Row>, indexes });
const company = (more: Record<string, 1 | -1> = {}): Index => ({ on: { companyId: 1, ...more } });

/** Money is kept in whole cents or kobo. Days are text, such as "2026-12-28". Moments are dates. */
export type Company = { id: number; name: string; field: string; currencies: Currency[]; fxRate: number; fxChangedAt: Date | null; fxChangedBy: string | null; agoMinimum: number; warnDays: number; createdAt: Date; /** Set while the owner of the app has paused the company. Nobody in it can sign in then. */ pausedAt: Date | null; pausedWhy: string | null;
  /** operator: runs fields and hires things in. service: hires things out and does jobs. both: has the two sides, with a switch between them. */
  kind: CompanyKind; country: string; /** What they answered when they signed up. */ answers: Record<string, string>; /** Pages switched off for everyone. */ hidden: string[];
  /** Is the last day of a hire charged? A contract can say something else. */
  countLast: boolean; /** After this many days on standby a hire is pointed out. */ standbyDays: number;
  /** Litres a dip may differ from the supplier's figure before it counts as short. */ agoAllowed: number;
  /** Printed on the invoices it sends. */ letterhead: Letterhead; taxes: Tax[]; payDays: number;
  /** It holds invented records that can be taken out in one go. */ sampleAt: Date | null; /** Asked to be closed. */ closeAskedAt: Date | null; /** A super admin switched the assistant on. */ aiOn: boolean;
};
export type CompanyKind = "operator" | "service" | "both";
/** in: what the company hires and pays for. out: what it hires out and is paid for. */
export type Side = "in" | "out";
export type Tax = { name: string; pct: number };
export type Letterhead = { address?: string; taxNo?: string; bank?: string };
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
  /** The side they look at, in a company that has both. */
  side: Side;
  /** Empty while their address is not confirmed yet. Everyone from before this was asked counts as confirmed, and so does whoever came in through a link we sent. */
  verifiedAt: Date | null;
  /** Sign-in with a second step. `key` is the shared secret, kept scrambled. `spare` are one-time codes, hashed. */
  second: { key: string; on: boolean; spare: string[]; last: number } | null;
};
export type EmailChoice = { on: AlertKind[]; summary: "off" | "day" | "week"; at: string };
export type SessionRow = { id: string; userId: number; expiresAt: Date };
export type Token = { id: string; kind: "invite" | "reset" | "verify" | "second" | /** The same for an owner, whose id it then holds. */ "owner"; userId: number; expiresAt: Date; usedAt: Date | null };
export type SignInAttempt = { id: number; email: string; at: Date };
export type Contractor = {
  id: number; companyId: number; name: string; shortName: string; service: string; contractNo: string; contractValue: number; currency: Currency;
  /** Certified and paid before the app was in use. */
  openingCertified: number; openingPaid: number;
  contactName: string | null; contactRole: string | null; contactEmail: string | null; importId: number | null;
  /** in: a contractor. out: a client. */
  side: Side; /** What this contract says about counting days. Empty: as the company does. */ countLast: boolean | null; breakdownPct: number | null;
  /** The last day of the contract. */ endsOn: string | null; /** Connected to this company's own Rigvara. */ linkId: number | null; address: string | null;
};
/** What an invoice charges for. Hire days and job tickets are on one invoice at most. */
export type InvoiceLine = { kind: "hire" | "ticket" | "other"; text: string; rentalId: number | null; ticketId: number | null; from: string | null; to: string | null; days: number | null; amount: number };
export type Dispute = { amount: number; reason: string; by: string; at: Date; state: "open" | "settled"; /** What was taken off in the end. */ credit: number | null; settledAt: Date | null; offer: { amount: number; side: Side; by: string } | null };
export type Invoice = {
  status: "open" | "draft" | "void"; lines: InvoiceLine[]; taxes: (Tax & { amount: number })[]; sentOn: string | null; /** When they said they would pay. */ promisedOn: string | null; note: string | null;
  /** Taken off after it was sent. `amount` is already without it. */ credit: number; dispute: Dispute | null; budgetId: number | null;
  /** The same invoice in the other company's books. */ twin: { companyId: number; invoiceId: number } | null;
  id: number; companyId: number; contractorId: number; number: string | null; period: string; amount: number; dueOn: string; remindedOn: string | null; remindedTo: string | null };
export type Payment = { id: number; companyId: number; invoiceId: number; amount: number; paidOn: string; reference: string | null; byUserId: number | null };
export type Rental = {
  id: number; companyId: number; code: string; name: string; shortName: string; contractorId: number; siteId: number | null; serial: string; waybill: string | null; startOn: string; endOn: string; returnedOn: string | null;
  currency: Currency; dayRate: number; offHireAskedAt: Date | null; importId: number | null;
  side: Side; what: "item" | "service"; standbyRate: number | null; /** Later rates. `dayRate` is the one it started with. */ rates: RateChange[]; /** Days that were not normal working days. */ marks: DayMark[];
  /** Empty: as the contract or the company says. */ countLast: boolean | null; breakdownPct: number | null;
  cancelledAt: Date | null; /** Agreed on with the other company. */ shareId: number | null; equipmentId: number | null; quoteId: number | null; budgetId: number | null;
  /** Never shared. */ note: string | null; /** What it would cost to own, to compare with hiring. */ buyPrice: number | null;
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
  /** Where waste went after the yard: who took it away, when, and the number on their paper. */ disposal: { on: string; by: string; paper: string } | null;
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
export type ReportSchedule = { id: number; companyId: number; report: ReportKey; every: "monday" | "day" | "month"; time: string; recipients: string[]; goesTo: string | null; formats: ("PDF" | "Excel")[]; nextAt: Date; side: Side };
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

/* The people who run the app itself. They are not in any company, and no company role reaches this. */
export type OwnerRow = { id: number; name: string; email: string; passwordHash: string; createdAt: Date; lastActiveAt: Date | null; /** The second sign-in step, which every owner has to have. */ second: User["second"] };
export type OwnerSession = { id: string; ownerId: number; expiresAt: Date };
/** Works once. Without an `ownerId` it makes a new owner, otherwise that owner chooses a new password. */
export type OwnerLink = { id: string; ownerId: number | null; name: string; email: string; expiresAt: Date; usedAt: Date | null; /** Made on the server for an owner who lost their phone: using it also ends the old second step. */ newPhone: boolean };
/** Everything owners do. Lines stay when the company they are about is gone. */
export type OwnerLogRow = { id: number; at: Date; ownerId: number; who: string; title: string; sub: string; companyId: number | null };
/** A line shown at the top of every page, to one company or to all of them. */
export type Notice = { id: number; text: string; tone: "blue" | "yellow" | "red"; companyId: number | null; at: Date; by: string; until: Date | null; endedAt: Date | null };
/** What the app costs, and when it starts to cost that. There is one, called "plan". */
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
/** How a company pays for the app, with the company's id. */
export type Billing = {
  id: number; trialEndsOn: string | null; /** The last day that is paid for. */ paidUntil: string | null; /** The day of the month a new month starts on. */ day: number | null;
  /** This company never pays. */
  free: boolean; card: Card | null; /** Reminders that went out for the current end. */ told: string[];
};
/** One payment to the app, or a try at one. It stays when the company goes, because the money did change hands. */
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
/* Two companies and what they agreed. A company only ever reads the other's figures from here, never from its own records. */
/** Two companies that work together, one entry for the pair. Each keeps its own contractor or client record. */
export type Link = {
  id: number; status: "invited" | "open" | "declined" | "stopped";
  /** Who asked, and the record they asked from. */ fromId: number; fromName: string; fromPartyId: number; /** The side the one who asked is on. */ fromSide: Side;
  toId: number | null; toName: string; toPartyId: number | null; email: string; who: string; at: Date; openedAt: Date | null; stoppedAt: Date | null; stoppedBy: string | null;
};
/** One hire both sides look at. Only these fields ever cross over. */
export type Share = {
  id: number; status: "open" | "stopped"; linkId: number | null; inId: number | null; inName: string; inRentalId: number | null; outId: number | null; outName: string; outRentalId: number | null; startedBy: Side;
  item: string; serial: string; waybill: string | null; site: string; currency: Currency;
  /** False until the other side agreed to the start. */ agreed: boolean;
  startOn: string; endOn: string; offOn: string | null; dayRate: number; standbyRate: number | null; rates: RateChange[]; marks: DayMark[]; countLast: boolean; breakdownPct: number;
  collectOn: string | null; collectNote: string | null; at: Date; stoppedAt: Date | null; stoppedBy: string | null;
  /** Who answers by email while the other company has no account. */ guest: { name: string; email: string } | null;
};
export type StepKind = "start" | "extend" | "standby" | "breakdown" | "working" | "rate" | "offhire";
/** One thing a side said. Nothing is changed or removed, so it always shows who agreed to what, and when. */
export type ShareStep = {
  id: number; shareId: number; side: Side; company: string; who: string; at: Date; kind: StepKind; from: string; to: string; dayRate: number | null; standbyRate: number | null; note: string | null;
  /** answered: the other side named another date, which is its own entry. */
  status: "open" | "agreed" | "disagreed" | "answered" | "withdrawn"; answerWho: string | null; answerCompany: string | null; answeredAt: Date | null; reason: string | null; remindedAt: Date | null;
};
/** Lets someone without an account look at one shared hire and answer. Kept as a hash. */
export type ShareKey = { id: string; /** Empty when it is only about connecting. */ shareId: number | null; linkId: number; side: Side; email: string; expiresAt: Date };
/** What came of something Rigvara pointed out. Only written once it really happened. */
export type Result = { id: number; companyId: number; side: Side; kind: "late" | "standby" | "billed" | "dispute"; title: string; amount: number; currency: Currency; on: string; who: string; rentalId: number | null; invoiceId: number | null };
/** How often something was tried lately, by person or address. */
export type Limit = { id: string; n: number; until: Date };

/* Service companies */
export type Equipment = {
  id: number; companyId: number; code: string; name: string; serial: string; category: string; dayRate: number; standbyRate: number | null; currency: Currency; place: string;
  /** What it cost to buy. */ price: number | null; serviceDueOn: string | null; inspectDueOn: string | null; certificateOn: string | null; note: string | null; retiredAt: Date | null; boughtOn: string | null;
};
export type QuoteLine = { text: string; equipmentId: number | null; days: number; dayRate: number; quantity: number };
export type Quote = { id: number; companyId: number; number: string; contractorId: number; title: string; currency: Currency; lines: QuoteLine[]; taxes: Tax[]; startOn: string; validUntil: string; note: string | null; status: "draft" | "sent" | "accepted" | "declined"; sentAt: Date | null; decidedAt: Date | null; by: string; /** For the client to answer without an account. */ key: string | null; decidedBy: string | null };
export type Ticket = {
  id: number; companyId: number; number: string; /** 1, and higher for a correction of a signed one. */ version: number; replaces: number | null; replacedBy: number | null; contractorId: number; rentalId: number | null; on: string; site: string; work: string; people: string[]; hours: number; hourRate: number; /** A fixed amount on top of the hours, or instead of them. */ extra: number; currency: Currency;
  status: "draft" | "signed"; signature: { name: string; role: string; at: Date; image: string; place: string | null } | null; by: string; at: Date;
};

/* Operators */
export type Request = {
  id: number; companyId: number; number: string; siteId: number; what: "hire" | "buy"; title: string; quantity: number; unit: string; neededOn: string; days: number | null; /** What they expect it to cost. */ cost: number; currency: Currency; reason: string; budgetId: number | null;
  status: "open" | "approved" | "declined" | "done" | "withdrawn"; byId: number; by: string; at: Date; decidedBy: string | null; decidedAt: Date | null; answer: string | null; rentalId: number | null;
};
export type Budget = { id: number; companyId: number; name: string; what: "well" | "project"; amount: number; currency: Currency; startOn: string; endOn: string | null; closedAt: Date | null };
/** A message about a disputed invoice. Both companies see it when the invoice was sent through Rigvara. */
export type Talk = { id: number; companyId: number; invoiceId: number; at: Date; who: string; company: string; text: string; mine: boolean };
export type Count = { id: number; companyId: number; siteId: number; status: "open" | "sent" | "approved"; by: string; byId: number; at: Date; sentAt: Date | null; approvedBy: string | null; approvedAt: Date | null; rows: { stockId: number; had: number; counted: number | null }[] };
/** What went wrong on the server, without anyone's data. */
export type Fault = { id: number; at: Date; where: string; what: string; n: number; key: string };
/** What the AI was used for, by month. Never what was asked or answered. */
export type AiUse = { id: number; companyId: number; month: string; kind: string; at: Date; cost: number; ok: boolean; by: number | null };
/** Which records are invented ones, by kind, with the company's id. */
export type Sample = { id: number; ids: Record<string, number[]> };
/** Naira to one dollar from a day on. Reports about the past keep using the rate of their time. */
export type Rate = { id: number; companyId: number; on: string; rate: number; was: number; by: string };
/** What owners wrote down about a company, with the company's id. The company never sees it. */
export type ClientNote = { id: number; note: string; by: string; at: Date };

const DAY = 86400;
export const tables = {
  companies: table<Company>()({ currencies: ["USD", "NGN"], fxRate: 1500, fxChangedAt: null, fxChangedBy: null, agoMinimum: 40000, warnDays: 3, pausedAt: null, pausedWhy: null, kind: "operator", country: "Nigeria", answers: {}, hidden: [], countLast: true, standbyDays: 7, agoAllowed: 0, letterhead: {}, taxes: [], payDays: 30, sampleAt: null, closeAskedAt: null, aiOn: false }),
  sites: table<Site>()({}, [company()]),
  users: table<User>()({ siteId: null, status: "active", passwordHash: null, lastActiveAt: null, removedAt: null, readAlerts: [], emails: null, summaryOn: null, side: "in", verifiedAt: new Date(0), second: null }, [{ on: { email: 1 }, unique: true }, company()]),
  sessions: table<SessionRow>()({}, [{ on: { userId: 1 } }, { on: { expiresAt: 1 }, expires: 0 }]),
  tokens: table<Token>()({ usedAt: null }, [{ on: { userId: 1 } }, { on: { expiresAt: 1 }, expires: 30 * DAY }]),
  signInAttempts: table<SignInAttempt>()({}, [{ on: { email: 1, at: 1 } }, { on: { at: 1 }, expires: DAY }]),
  contractors: table<Contractor>()({ contractValue: 0, openingCertified: 0, openingPaid: 0, contactName: null, contactRole: null, contactEmail: null, importId: null, side: "in", countLast: null, breakdownPct: null, endsOn: null, linkId: null, address: null }, [company()]),
  invoices: table<Invoice>()({ number: null, remindedOn: null, remindedTo: null, status: "open", lines: [], taxes: [], sentOn: null, promisedOn: null, note: null, credit: 0, dispute: null, budgetId: null, twin: null }, [company(), { on: { contractorId: 1 } }]),
  payments: table<Payment>()({ reference: null, byUserId: null }, [company(), { on: { invoiceId: 1 } }]),
  rentals: table<Rental>()({ siteId: null, waybill: null, returnedOn: null, offHireAskedAt: null, importId: null, side: "in", what: "item", standbyRate: null, rates: [], marks: [], countLast: null, breakdownPct: null, cancelledAt: null, shareId: null, equipmentId: null, quoteId: null, budgetId: null, note: null, buyPrice: null }, [{ on: { companyId: 1, code: 1 }, unique: true }, { on: { contractorId: 1 } }]),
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
  backloadLines: table<BackloadLine>()({ quantity: null, fromStockId: null, toStockId: null, rentalId: null, outcome: null, missing: false, disposal: null }, [company(), { on: { backloadId: 1 } }]),
  files: table<FileRecord>()({ bytes: null, mime: null, storageKey: null, missing: false, belongsSub: "", entity: null, entityId: null, contractorId: null, addedBy: null, addedOn: null, expiresOn: null, visibility: "everyone", versions: 1, askedAt: null, details: {}, removedAt: null }, [company()]),
  activity: table<Activity>()({ whoSub: "", sub: "", short: null, before: null, after: null, tone: null, entity: null, entityId: null, detail: {} }, [company({ at: -1 }), company({ entity: 1, entityId: 1 }), { on: { at: -1 } }]),
  history: table<History>()({ panel: true }, [company({ entity: 1, entityId: 1 })]),
  messages: table<Message>()({ companyId: null, html: null, replyTo: null, attachments: null, sentAt: null, tries: 0, error: null, entity: null, entityId: null, lostFiles: false, doneAt: null }, [{ on: { status: 1, nextAt: 1 } }, company({ at: -1 }), { on: { at: 1 }, expires: 180 * DAY }]),
  tasks: table<Task>()({ stockId: null, doneAt: null }, [company()]),
  reportRuns: table<ReportRun>()({}, [company({ at: -1 })]),
  reportSchedules: table<ReportSchedule>()({ goesTo: null, side: "in" }, [company(), { on: { nextAt: 1 } }]),
  imports: table<Import>()({ matched: 0, dateOrder: "dmy", onExisting: "update", fixes: {}, status: "open", finishedAt: null, result: null }, [company()]),
  importMatches: table<ImportMatch>()({}, [{ on: { companyId: 1, kind: 1, column: 1 }, unique: true }]),
  changes: table<Change>()({ result: null }, [{ on: { at: 1 }, expires: 120 * DAY }]),
  pulse: table<Pulse>()({ rev: 0, by: null, who: "", entity: null, entityId: null, checked: -1, checkedAt: null }),
  presence: table<Presence>()({ path: "", pop: "" }, [company(), { on: { at: 1 }, expires: 120 }]),
  alerts: table<Alert>()({ siteId: null, event: false, by: null, told: [], goneAt: null }, [{ on: { companyId: 1, key: 1 }, unique: true }, { on: { at: 1 } }]),
  jobs: table<Job>()({ until: new Date(0) }),
  owners: table<OwnerRow>()({ lastActiveAt: null, second: null }, [{ on: { email: 1 }, unique: true }]),
  ownerSessions: table<OwnerSession>()({}, [{ on: { ownerId: 1 } }, { on: { expiresAt: 1 }, expires: 0 }]),
  ownerLinks: table<OwnerLink>()({ ownerId: null, name: "", email: "", usedAt: null, newPhone: false }, [{ on: { expiresAt: 1 }, expires: 30 * DAY }]),
  ownerLog: table<OwnerLogRow>()({ sub: "", companyId: null }, [{ on: { at: -1 } }, company({ at: -1 })]),
  notices: table<Notice>()({ companyId: null, until: null, endedAt: null }, [company()]),
  plan: table<PlanRow>()({ ngn: 6000000, usd: null, trialDays: 7, graceDays: 7, startedOn: null, oldNgn: null, oldUsd: null, changedOn: null }),
  billing: table<Billing>()({ trialEndsOn: null, paidUntil: null, day: null, free: false, card: null, told: [] }),
  charges: table<Charge>()({ live: true, months: 1, auto: false, status: "open", email: "", paidAt: null, how: null, error: null, from: null, until: null, pageId: null, paymentId: null, customer: null, looks: 0, lookAt: null, refunded: 0, refunds: [], disputed: false, note: null }, [{ on: { key: 1 }, unique: true }, { on: { reference: 1 }, unique: true }, company({ at: -1 }), { on: { status: 1, lookAt: 1 } }, { on: { paymentId: 1 } }]),
  clientNotes: table<ClientNote>()({ note: "" }),
  links: table<Link>()({ status: "invited", toId: null, toPartyId: null, openedAt: null, stoppedAt: null, stoppedBy: null }, [{ on: { fromId: 1 } }, { on: { toId: 1 } }]),
  shares: table<Share>()({ status: "open", linkId: null, inId: null, inRentalId: null, outId: null, outRentalId: null, waybill: null, agreed: false, offOn: null, standbyRate: null, rates: [], marks: [], countLast: true, breakdownPct: 0, collectOn: null, collectNote: null, stoppedAt: null, stoppedBy: null, guest: null }, [{ on: { inId: 1 } }, { on: { outId: 1 } }, { on: { linkId: 1 } }]),
  shareSteps: table<ShareStep>()({ dayRate: null, standbyRate: null, note: null, status: "open", answerWho: null, answerCompany: null, answeredAt: null, reason: null, remindedAt: null }, [{ on: { shareId: 1 } }, { on: { status: 1, at: 1 } }]),
  shareKeys: table<ShareKey>()({}, [{ on: { shareId: 1 } }, { on: { linkId: 1 } }, { on: { expiresAt: 1 }, expires: 0 }]),
  results: table<Result>()({ rentalId: null, invoiceId: null }, [company({ on: -1 })]),
  limits: table<Limit>()({ n: 0, until: new Date(0) }, [{ on: { until: 1 }, expires: 0 }]),
  equipment: table<Equipment>()({ serial: "", category: "", standbyRate: null, place: "", price: null, serviceDueOn: null, inspectDueOn: null, certificateOn: null, note: null, retiredAt: null, boughtOn: null }, [{ on: { companyId: 1, code: 1 }, unique: true }]),
  quotes: table<Quote>()({ note: null, taxes: [], status: "draft", sentAt: null, decidedAt: null, key: null, decidedBy: null }, [{ on: { companyId: 1, number: 1 }, unique: true }, { on: { key: 1 } }]),
  tickets: table<Ticket>()({ version: 1, replaces: null, replacedBy: null, rentalId: null, site: "", people: [], hours: 0, hourRate: 0, extra: 0, status: "draft", signature: null }, [{ on: { companyId: 1, number: 1, version: 1 }, unique: true }]),
  requests: table<Request>()({ unit: "off", days: null, reason: "", budgetId: null, status: "open", decidedBy: null, decidedAt: null, answer: null, rentalId: null }, [{ on: { companyId: 1, number: 1 }, unique: true }]),
  budgets: table<Budget>()({ endOn: null, closedAt: null }, [company()]),
  talks: table<Talk>()({}, [company({ invoiceId: 1 })]),
  counts: table<Count>()({ status: "open", sentAt: null, approvedBy: null, approvedAt: null }, [company()]),
  faults: table<Fault>()({ n: 1 }, [{ on: { key: 1 }, unique: true }, { on: { at: 1 }, expires: 60 * DAY }]),
  aiUses: table<AiUse>()({ cost: 0, ok: true, by: null }, [company({ month: 1 })]),
  samples: table<Sample>()({ ids: {} }),
  rates: table<Rate>()({}, [{ on: { companyId: 1, on: 1 }, unique: true }]),
};
export type Tables = typeof tables;
export type TableName = keyof Tables;

export type Currency = "USD" | "NGN";
export type Role = "Super admin" | "Manager" | "Finance" | "Materials" | "Field" | "Viewer";
export type BackloadStatus = "packing" | "checked" | "loaded" | "sailing" | "received";
export type Reason = "Waste" | "Return" | "Repair" | "Off-hire";
export type FileType = "Waybill" | "Photo" | "Certificate" | "Invoice" | "Contract";
export type Entity = "rental" | "contractor" | "invoice" | "stock" | "backload" | "ago" | "file" | "user" | "settings" | "import" | "share" | "equipment" | "quote" | "ticket" | "request" | "budget";
export type ActivityKind = "added" | "changed" | "removed" | "signin" | "automatic";
export type Area = "Rentals" | "Inventory" | "AGO tracker" | "Backload" | "Payments" | "Team" | "Files" | "Settings" | "Reports" | "Contractors" | "Equipment" | "Quotes" | "Job tickets" | "Requests";
export type ReportKey = "monthly" | "rentals" | "statement" | "stock" | "ago" | "backload" | "money" | "use" | "ahead";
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
