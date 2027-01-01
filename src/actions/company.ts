import { APP_NAME } from "@/lib/app";
import { action, day, email, find, id, maybe, Refuse, text, z, type Actions, type Ctx, type Row } from "./engine";
import { newToken, tokenId } from "@/lib/passwords";
import { appUrl, mailbox } from "@/lib/mail";
import { allow } from "@/lib/limits";
import { aiThere } from "@/ai/run";
import { askToConfirm } from "@/lib/confirm";
import { AGO_SERVICES } from "@/lib/ago";
import { KINDS, PAGES, sidesOf, type PageKey } from "@/lib/sides";
import { firstWord, litres, num } from "@/lib/format";
import { ROLES } from "@/lib/roles";
import { dm } from "@/lib/dates";
import { EVERY, nextRun } from "@/lib/schedule";
import { REPORT_KEYS, reportOf } from "@/lib/reports";
import { ALERT_KINDS, mayGet, type AlertKind } from "@/lib/alert-kinds";

const role = z.enum(ROLES as [string, ...string[]]).transform((r) => r as (typeof ROLES)[number]);
async function lastAdmin(c: Ctx, userId: number) {
  const admins = await c.tx.users.find({ companyId: c.companyId, role: "Super admin", status: "active" });
  return admins.length === 1 && admins[0].id === userId;
}
async function invite(c: Ctx, u: Row<"users">) {
  const token = newToken();
  await c.tx.tokens.remove({ userId: u.id, kind: "invite" });
  await c.tx.tokens.add({ id: tokenId(token), kind: "invite", userId: u.id, expiresAt: new Date(Date.now() + 7 * 86400000) });
  const link = `${appUrl()}/join/${token}`;
  c.mail({ to: `${u.name} <${u.email}>`, subject: `${c.s.user.name} invited you to ${APP_NAME}`, body: `Hello ${firstWord(u.name)},\n\n${c.s.user.name} added you to ${c.s.company.name} on ${APP_NAME} as ${u.role}.\n\nChoose a password here. The link works for seven days.\n${link}\n\n${APP_NAME}`, entity: "user", entityId: u.id });
  return link;
}

const keepRate = async (c: Ctx, was: number, rate: number) => { const had = await c.tx.rates.one({ companyId: c.companyId, on: c.on }); await c.tx.rates.put({ companyId: c.companyId, on: c.on }, { rate, was: had?.was ?? was, by: c.s.user.name }); };
/** Emails to people outside only go out once the sender showed their own address is real. Without a mailbox nothing goes out anyway. */
export async function confirmed(c: Ctx) { const u = await c.tx.users.one({ id: c.s.user.id }); if (u && !u.verifiedAt && mailbox()) throw new Refuse("Confirm your email address first. The link is in your inbox.", 403); }

export const companyActions: Actions = {
  "team.invite": action({
    need: ["People and roles", "Full"],
    input: z.object({ name: text("the name", 80), email, role, siteId: id.nullable() }),
    async run(c, i) {
      await allow(c.tx, `team:${c.companyId}`, 40, 60);
      await confirmed(c);
      const taken = await c.tx.users.one({ email: i.email });
      if (taken) throw new Refuse(taken.companyId === c.companyId ? `${taken.name} already uses this address` : "This address cannot be invited");
      if (i.siteId && !c.s.sites.some((x) => x.id === i.siteId)) throw new Refuse("This site does not exist");
      const u = await c.tx.users.add({ ...i, companyId: c.companyId, status: "invited" });
      const link = await invite(c, u);
      await c.log({ title: `${u.name} invited`, sub: "Team", short: `${u.name} invited`, before: null, after: u.role, kind: "added", area: "Team", entity: "user", entityId: u.id });
      return { link, name: u.name };
    },
  }),
  "team.resend": action({
    need: ["People and roles", "Full"], input: z.object({ id }),
    async run(c, i) {
      const u = await find(c, "users", i.id, "This person");
      if (u.status !== "invited") throw new Refuse(`${u.name} has already joined`);
      return { link: await invite(c, u), name: u.name };
    },
  }),
  "team.role": action({
    need: ["People and roles", "Full"], input: z.object({ id, role }),
    async run(c, i) {
      const u = await find(c, "users", i.id, "This person");
      const m = await c.merge({ title: `${u.name}'s role`, entity: "user", entityId: u.id }, { role: { label: "Role", now: u.role, mine: i.role } });
      i.role = m.role;
      if (u.role === i.role) return;
      if (await lastAdmin(c, u.id)) throw new Refuse("You are the only super admin. Make someone else super admin first.");
      await c.tx.users.set({ id: u.id }, { role: i.role });
      await c.log({ title: `${u.name}'s role changed`, sub: "Team", short: `${u.name} is now ${i.role}`, before: u.role, after: i.role, kind: "changed", area: "Team", entity: "user", entityId: u.id, detail: { undo: { action: "team.role", payload: { id: u.id, role: u.role }, label: "Put old role back" } } });
    },
  }),
  "team.site": action({
    need: ["People and roles", "Full"], input: z.object({ id, siteId: id.nullable() }),
    async run(c, i) {
      const u = await find(c, "users", i.id, "This person");
      const name = (x: number | null) => (x ? c.s.sites.find((s) => s.id === x)?.name ?? "" : "All sites");
      if (i.siteId && !name(i.siteId)) throw new Refuse("This site does not exist");
      const m = await c.merge({ title: `${u.name}'s site`, entity: "user", entityId: u.id }, { siteId: { label: "Site", now: u.siteId, mine: i.siteId, say: (v) => name(v as number | null) } });
      i.siteId = m.siteId;
      if (u.siteId === i.siteId) return;
      await c.tx.users.set({ id: u.id }, { siteId: i.siteId });
      await c.log({ title: `${u.name}'s site changed`, sub: "Team", before: name(u.siteId), after: name(i.siteId), kind: "changed", area: "Team", entity: "user", entityId: u.id });
    },
  }),
  "team.remove": action({
    need: ["People and roles", "Full"], input: z.object({ id }),
    async run(c, i) {
      const u = await find(c, "users", i.id, "This person");
      if (u.id === c.s.user.id) throw new Refuse("You cannot remove yourself");
      await c.tx.sessions.remove({ userId: u.id });
      await c.tx.tokens.remove({ userId: u.id });
      await c.tx.users.set({ id: u.id }, { status: "removed", removedAt: c.at });
      await c.log({ title: `${u.name} lost access`, sub: "Team", short: `${u.name} lost access`, before: u.status === "invited" ? "Invited" : "Active", after: "Access removed", kind: "removed", area: "Team", entity: "user", entityId: u.id });
      await c.tell("team", { title: `${u.name} lost access`, sub: `Removed by ${c.s.user.name}`, href: "/team" });
    },
  }),
  "team.restore": action({
    need: ["People and roles", "Full"], input: z.object({ id }),
    async run(c, i) {
      const u = await find(c, "users", i.id, "This person");
      await c.tx.users.set({ id: u.id }, { status: u.passwordHash ? "active" : "invited", removedAt: null });
      await c.log({ title: `${u.name} has access again`, sub: "Team", short: `${u.name} has access again`, before: "Access removed", after: u.passwordHash ? "Active" : "Invited", kind: "added", area: "Team", entity: "user", entityId: u.id });
    },
  }),
  "settings.save": action({
    need: "any",
    input: z.object({
      name: text("the company name", 80), field: text("the field or asset", 80), fxRate: z.number({ error: "The rate must be a number" }).positive("The rate must be more than zero").max(1e6),
      agoMinimum: z.number({ error: "The AGO minimum must be a number" }).min(0, "The AGO minimum cannot be below zero"), warnDays: z.number().int().min(0).max(60),
    }),
    async run(c, i) {
      const co = c.s.company, me = c.s.user.role;
      if (me !== "Super admin" && me !== "Manager" && me !== "Finance") throw new Refuse("Your role cannot change settings. Ask a super admin.", 403);
      Object.assign(i, await c.merge({ title: "Company settings", entity: "settings" }, {
        name: { label: "Company name", now: co.name, mine: i.name }, field: { label: "Field or asset", now: co.field, mine: i.field },
        fxRate: { label: "Exchange rate", now: co.fxRate, mine: i.fxRate, say: (v) => `₦${num(Number(v), 2)} to $1` }, agoMinimum: { label: "AGO minimum", now: co.agoMinimum, mine: i.agoMinimum, say: (v) => litres(Number(v)) },
        warnDays: { label: "Warn before off-hire", now: co.warnDays, mine: i.warnDays, say: (v) => `${v} days` },
      }));
      if (me === "Finance" && (i.name !== co.name || i.field !== co.field || i.agoMinimum !== co.agoMinimum || i.warnDays !== co.warnDays)) throw new Refuse("Finance can only change the exchange rate", 403);
      const rate = i.fxRate !== co.fxRate;
      await c.tx.companies.set({ id: co.id }, { ...i, ...(rate ? { fxChangedAt: c.at, fxChangedBy: c.s.user.name } : {}) });
      if (rate) await c.log({ title: "Exchange rate changed", sub: "Settings", short: `Rate set to ₦${num(i.fxRate, 2)}`, before: `₦${num(co.fxRate, 2)} to $1`, after: `₦${num(i.fxRate, 2)} to $1`, kind: "changed", area: "Settings", entity: "settings", detail: { undo: { action: "settings.rate", payload: { fxRate: co.fxRate }, label: "Put old rate back" } } });
      if (rate) await keepRate(c, co.fxRate, i.fxRate);
      const rows = [["Company name", co.name, i.name], ["Field or asset", co.field, i.field], ["AGO minimum", litres(co.agoMinimum), litres(i.agoMinimum)], ["Warn before off-hire", `${co.warnDays} days`, `${i.warnDays} days`]].filter(([, a, b]) => a !== b).map(([what, before, after]) => ({ what, before, after }));
      for (const r of rows) await c.log({ title: `${r.what} changed`, sub: "Settings", before: r.before, after: r.after, kind: "changed", area: "Settings", entity: "settings" });
      return { changed: rate || rows.length > 0 };
    },
  }),
  /** How the company works: what it does, how days are counted, and what is on its invoices. */
  "company.save": action({
    need: ["People and roles", "Full"],
    input: z.object({
      kind: z.enum(["operator", "service", "both"]), country: text("the country", 60), countLast: z.boolean(), standbyDays: z.number({ error: "The days must be a number" }).int().min(1).max(365), agoAllowed: z.number({ error: "The litres must be a number" }).min(0).max(1e6), payDays: z.number({ error: "The days must be a number" }).int().min(0).max(365),
      hidden: z.array(z.enum(Object.keys(PAGES) as [PageKey, ...PageKey[]])), letterhead: z.object({ address: z.string().trim().max(300).default(""), taxNo: z.string().trim().max(60).default(""), bank: z.string().trim().max(500).default("") }), taxes: z.array(z.object({ name: text("the name of the tax", 40), pct: z.number({ error: "The tax must be a number" }).min(-100).max(100) })).max(5),
    }),
    async run(c, i) {
      const co = c.s.company, kinds = (v: unknown) => KINDS[v as keyof typeof KINDS].title, pages = (v: unknown) => (v as PageKey[]).map((p) => PAGES[p]?.label ?? p).join(", ") || "None", taxText = (v: unknown) => (v as typeof i.taxes).map((t) => `${t.name} ${t.pct}%`).join(", ") || "None", yes = (v: unknown) => (v ? "Yes" : "No");
      const LABEL: Record<keyof typeof i, [string, ((v: unknown) => string)?]> = { kind: ["What the company does", kinds], country: ["Country"], countLast: ["Last day is charged", yes], standbyDays: ["Standby is long after", (v) => `${v} days`], agoAllowed: ["AGO difference allowed", (v) => litres(Number(v))], payDays: ["Invoices are due after", (v) => `${v} days`], hidden: ["Pages switched off", pages], letterhead: ["On your invoices", (v) => Object.values(v as object).filter(Boolean).join(", ") || "Nothing"], taxes: ["Taxes", taxText] };
      const m = await c.merge({ title: "Company settings", entity: "settings" }, Object.fromEntries(Object.entries(LABEL).map(([k, [label, say]]) => [k, { label, now: co[k as keyof typeof i], mine: i[k as keyof typeof i], say }]))) as unknown as typeof i;
      const say = (k: keyof typeof i, v: unknown) => LABEL[k][1]?.(v) ?? String(v), rows = (Object.keys(LABEL) as (keyof typeof i)[]).filter((k) => say(k, co[k]) !== say(k, m[k]));
      await c.tx.companies.set({ id: co.id }, m);
      if (m.kind !== co.kind && sidesOf(m.kind).includes("in") && !(await c.tx.agoServices.count({ companyId: co.id }))) await c.tx.agoServices.addAll(AGO_SERVICES.map((name, sort) => ({ companyId: co.id, name, sort })));
      for (const k of rows) await c.log({ title: `${LABEL[k][0]} changed`, sub: "Settings", before: say(k, co[k]), after: say(k, m[k]), kind: "changed", area: "Settings", entity: "settings" });
      return { changed: rows.length > 0 };
    },
  }),
  /** The assistant sends what it reads to another company, so it stays off until a super admin turns it on. */
  "ai.set": action({
    need: ["People and roles", "Full"],
    input: z.object({ on: z.boolean() }),
    async run(c, i) {
      if (i.on && !aiThere()) throw new Refuse("The assistant is not set up here");
      if (i.on === c.s.company.aiOn) return { on: i.on };
      await c.tx.companies.set({ id: c.companyId }, { aiOn: i.on });
      await c.log({ title: `Assistant turned ${i.on ? "on" : "off"}`, sub: "Settings", before: i.on ? "Off" : "On", after: i.on ? "On" : "Off", kind: "changed", area: "Settings", entity: "settings" });
      return { on: i.on };
    },
  }),
  /** The side someone looks at, in a company that has both. */
  "email.confirm": action({
    need: "any", input: z.object({}),
    async run(c) {
      const u = (await c.tx.users.one({ id: c.s.user.id }))!;
      if (u.verifiedAt) throw new Refuse("Your email address is already confirmed");
      if (!mailbox()) throw new Refuse("No mailbox is connected yet, so nothing can be sent");
      await allow(c.tx, `confirm:${u.id}`, 5, 60);
      await askToConfirm(c.tx, u, c.companyId);
    },
  }),
  "side.set": action({
    need: "any", input: z.object({ side: z.enum(["in", "out"]) }),
    async run(c, i) {
      if (!sidesOf(c.s.company.kind).includes(i.side)) throw new Refuse("Your company only has one side");
      await c.tx.users.set({ id: c.s.user.id }, { side: i.side });
    },
  }),
  /** Asks the owner of the app to close the account. Nothing is removed by this. */
  "company.close": action({
    need: ["People and roles", "Full"], input: z.object({ close: z.boolean(), why: maybe(1000) }),
    async run(c, i) {
      if (!!c.s.company.closeAskedAt === i.close) throw new Refuse(i.close ? "You already asked for this" : "You did not ask for this");
      await c.tx.companies.set({ id: c.companyId }, { closeAskedAt: i.close ? c.at : null });
      await c.log({ title: i.close ? "Asked to close the account" : "The account stays open", sub: "Settings", before: i.close ? "Open" : "Asked to close", after: i.close ? "Asked to close" : "Open", kind: "changed", area: "Settings", entity: "settings", tone: i.close ? "red" : undefined, detail: { reason: i.why ?? undefined } });
      const to = process.env.CONTACT_EMAIL?.trim();
      if (to) c.mail({ to, subject: `${c.s.company.name} ${i.close ? "asks to close its account" : "wants to stay"}`, body: `${c.s.user.name}, ${c.s.user.email}\n\n${i.why ?? "No reason given."}\n\nCompany ${c.companyId}. It is on the owner pages.` });
    },
  }),
  "settings.rate": action({
    need: ["Service charges", "Full"], input: z.object({ fxRate: z.number().positive().max(1e6) }),
    async run(c, i) {
      const was = c.s.company.fxRate;
      if (was === i.fxRate) throw new Refuse(`The rate is already ₦${num(was, 2)}`);
      await c.tx.companies.set({ id: c.companyId }, { fxRate: i.fxRate, fxChangedAt: c.at, fxChangedBy: c.s.user.name });
      await keepRate(c, was, i.fxRate);
      await c.log({ title: "Exchange rate changed", sub: "Settings", short: `Rate set to ₦${num(i.fxRate, 2)}`, before: `₦${num(was, 2)} to $1`, after: `₦${num(i.fxRate, 2)} to $1`, kind: "changed", area: "Settings", entity: "settings" });
    },
  }),
  "site.add": action({
    need: ["People and roles", "Full"], input: z.object({ name: text("the site name", 60), kind: z.enum(["yard", "field"]), port: maybe(60) }),
    async run(c, i) {
      if (c.s.sites.some((x) => x.name.toLowerCase() === i.name.toLowerCase())) throw new Refuse(`${i.name} already exists`);
      const s = await c.tx.sites.add({ companyId: c.companyId, name: i.name, kind: i.kind, port: i.port ?? i.name });
      await c.log({ title: `${i.name} added`, sub: "Settings, sites", before: null, after: i.kind === "yard" ? "Yard on shore" : "Field site", kind: "added", area: "Settings", entity: "settings" });
      return { id: s.id };
    },
  }),
  "tank.add": action({
    need: ["AGO tracker", "Full"], input: z.object({ siteId: id, name: text("the tank name", 60), capacity: z.number({ error: "The size must be a number" }).positive("The size must be more than zero"), litres: z.number({ error: "The litres must be a number" }).min(0) }),
    async run(c, i) {
      const site = c.s.sites.find((x) => x.id === i.siteId);
      if (!site) throw new Refuse("This site does not exist");
      if (i.litres > i.capacity) throw new Refuse("A tank cannot hold more than its size");
      await c.tx.tanks.add({ ...i, companyId: c.companyId });
      const days = await c.tx.agoDays.find({ companyId: c.companyId, siteId: i.siteId });
      const last = days.sort((a, b) => (a.on < b.on ? 1 : -1))[0];
      // What is already in the tank opens the ledger, or joins the current day.
      if (last) await c.tx.agoDays.set({ id: last.id }, { received: last.received + i.litres });
      else await c.tx.agoDays.add({ companyId: c.companyId, siteId: i.siteId, on: c.on, opening: i.litres });
      await c.log({ title: `${i.name} added`, sub: `AGO tracker, ${site.name}`, before: null, after: `${litres(i.litres)} of ${num(i.capacity)}`, kind: "added", area: "AGO tracker", entity: "ago" });
    },
  }),
  /** What this person gets by email. Their own choice, so nobody else can be changing it. */
  "emails.save": action({
    need: "any", input: z.object({ on: z.array(z.enum(ALERT_KINDS as [AlertKind, ...AlertKind[]])), summary: z.enum(["off", "day", "week"]), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Write the time as 07:00") }),
    async run(c, i) { await c.tx.users.set({ id: c.s.user.id }, { emails: { ...i, on: ALERT_KINDS.filter((k) => i.on.includes(k) && mayGet(c.s.user.role, k)) } }); },
  }),
  "alerts.read": action({
    need: "any", input: z.object({ keys: z.array(z.string().max(200)).max(500) }),
    async run(c, i) { await c.tx.users.set({ id: c.s.user.id }, { readAlerts: i.keys }); },
  }),
  "report.schedule": action({
    need: "any",
    input: z.object({ id: id.nullish(), report: z.enum(REPORT_KEYS), every: z.enum(["monday", "day", "month"]), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), recipients: z.array(email).min(1, "Fill in who it goes to").max(50), formats: z.array(z.enum(["PDF", "Excel"])).min(1, "Pick PDF or Excel") }),
    async run(c, { id: old, ...i }) {
      if (c.s.user.role === "Viewer" || c.s.user.role === "Field") throw new Refuse("Your role cannot schedule reports", 403);
      if (old) {
        const was = await find(c, "reportSchedules", old, "The schedule"), list = (v: unknown) => (v as string[]).join(", ");
        Object.assign(i, await c.merge({ title: `${reportOf(was.report, was.side).title} schedule` }, {
          every: { label: "How often", now: was.every, mine: i.every, say: (v) => EVERY[v as typeof was.every] }, time: { label: "Time", now: was.time, mine: i.time },
          recipients: { label: "Goes to", now: was.recipients, mine: i.recipients, say: list }, formats: { label: "Format", now: was.formats, mine: i.formats, say: list },
        }));
        const same = was.recipients.join() === i.recipients.join(), nextAt = nextRun(i.every, i.time, c.at);
        await c.tx.reportSchedules.set({ id: was.id }, { ...i, nextAt, goesTo: same ? was.goesTo : null });
        await c.log({ title: `${reportOf(i.report, was.side).title} schedule changed`, sub: "Reports", before: `${EVERY[was.every]}, ${was.time}`, after: `${EVERY[i.every]}, ${i.time}`, kind: "changed", area: "Reports" });
        return;
      }
      await c.tx.reportSchedules.add({ ...i, side: c.s.side, companyId: c.companyId, nextAt: nextRun(i.every, i.time, c.at) });
      await c.log({ title: `${reportOf(i.report, c.s.side).title} scheduled`, sub: "Reports", before: null, after: `Goes to ${i.recipients.length === 1 ? i.recipients[0] : `${i.recipients.length} people`}`, kind: "added", area: "Reports" });
    },
  }),
  "report.unschedule": action({
    need: "any", input: z.object({ id }),
    async run(c, i) {
      if (c.s.user.role === "Viewer" || c.s.user.role === "Field") throw new Refuse("Your role cannot change schedules", 403);
      const r = await find(c, "reportSchedules", i.id, "The schedule");
      await c.tx.reportSchedules.remove({ id: r.id });
      await c.log({ title: `${reportOf(r.report, r.side).title} no longer sent`, sub: "Reports", before: "Sent automatically", after: "Stopped", kind: "removed", area: "Reports" });
    },
  }),
  "file.save": action({
    need: "any",
    input: z.object({ id, waybill: maybe(60), supplier: maybe(120), sent: z.number().min(0).nullish(), expiresOn: day("the expiry date").nullish() }),
    async run(c, i) {
      const f = await find(c, "files", i.id, "The file");
      if (c.s.user.role === "Viewer") throw new Refuse("Your role cannot change files", 403);
      Object.assign(i, await c.merge({ title: f.name, entity: "file", entityId: f.id }, {
        waybill: { label: "Waybill number", now: f.details.waybill ?? null, mine: i.waybill }, supplier: { label: "Supplier", now: f.details.supplier ?? null, mine: i.supplier },
        sent: { label: "Quantity sent", now: f.details.sent ?? null, mine: i.sent }, expiresOn: { label: "Expiry date", now: f.expiresOn, mine: i.expiresOn },
      }));
      const details = { ...f.details, waybill: i.waybill ?? undefined, supplier: i.supplier ?? undefined, sent: i.sent ?? undefined };
      const rows = [["Waybill number", f.details.waybill, details.waybill], ["Supplier", f.details.supplier, details.supplier], ["Quantity sent", f.details.sent, details.sent], ["Expiry date", f.expiresOn, i.expiresOn]].filter(([, a, b]) => (a ?? "") !== (b ?? "")).map(([what, before, after]) => ({ what: String(what), before: String(before ?? "Blank"), after: String(after ?? "Blank") }));
      await c.tx.files.set({ id: f.id }, { details, expiresOn: i.expiresOn ?? null });
      if (rows.length) await c.log({ title: `${f.name} details changed`, sub: "Files", before: rows[0].before, after: rows[0].after, kind: "changed", area: "Files", entity: "file", entityId: f.id, detail: { rows } });
    },
  }),
  "file.remove": action({
    need: "any", input: z.object({ id }),
    async run(c, i) {
      const f = await find(c, "files", i.id, "The file");
      if (c.s.user.role === "Viewer" || c.s.user.role === "Field") throw new Refuse("Your role cannot remove files", 403);
      await c.tx.files.set({ id: f.id }, { removedAt: c.at });
      await c.log({ title: `${f.name} removed`, sub: `Files, ${f.belongsLabel}`, before: "Kept", after: "Removed", kind: "removed", area: "Files", entity: "file", entityId: f.id, detail: { undo: { action: "file.restore", payload: { id: f.id }, label: "Put the file back" } } });
    },
  }),
  "file.restore": action({
    need: "any", input: z.object({ id }),
    async run(c, i) {
      const f = await find(c, "files", i.id, "The file");
      if (!f.removedAt) throw new Refuse("This file is already back");
      if (c.s.user.role === "Viewer" || c.s.user.role === "Field") throw new Refuse("Your role cannot restore files", 403);
      await c.tx.files.set({ id: f.id }, { removedAt: null });
      await c.log({ title: `${f.name} put back`, sub: `Files, ${f.belongsLabel}`, before: "Removed", after: "Kept", kind: "added", area: "Files", entity: "file", entityId: f.id });
    },
  }),
  "file.ask": action({
    need: "any", input: z.object({ ids: z.array(id).min(1).max(50) }),
    async run(c, i) {
      if (c.s.user.role === "Viewer" || c.s.user.role === "Field") throw new Refuse("Your role cannot send messages", 403);
      const files = await c.tx.files.find({ companyId: c.companyId, id: { $in: i.ids }, removedAt: null });
      const cons = await c.tx.contractors.find({ companyId: c.companyId });
      let sent = 0;
      for (const f of files) {
        const con = cons.find((x) => x.id === f.contractorId);
        if (!con?.contactEmail) continue;
        const paper = f.name.replace(/\.[a-z0-9]{2,5}$/i, "");
        c.mail({
          to: `${con.contactName} <${con.contactEmail}>`, subject: f.missing ? `Please send us your ${paper.toLowerCase()}` : `Please renew ${paper}`,
          body: `Hello ${firstWord(con.contactName ?? "there")},\n\n${f.missing ? `We do not have your ${paper.toLowerCase()} for contract ${con.contractNo}.` : `${paper} expires on ${dm(f.expiresOn!)}.`} Please send us ${f.missing ? "a copy" : "the new one"}.\n\nThank you,\n${c.s.user.name}\n${c.s.company.name}`, entity: "file", entityId: f.id,
        });
        await c.tx.files.set({ id: f.id }, { askedAt: c.at });
        await c.hist("contractor", con.id, `Asked for ${paper.replace(/^[A-Z]+-\d+ /, "").toLowerCase()}`);
        sent++;
      }
      if (!sent) throw new Refuse("There is no email address for these contractors");
      await c.log({ title: sent === 1 ? "Paper asked for" : `${sent} papers asked for`, sub: "Files", short: sent === 1 ? "Paper asked for" : `${sent} papers asked for`, kind: "added", area: "Files" });
      return { sent };
    },
  }),
};
