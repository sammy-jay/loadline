"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useLive } from "../live";
import { closePop, Field, openPop, Pick } from "../ui";
import { PopForm } from "./base";
import { AddRental, CancelHire, DayTypes, EditHire, ExtendHire, MarkReturned, NewRate, OffHire } from "./rentals";
import { Answer, InviteParty, ShareHire, StopLink, StopShare } from "./share";
import { Chase, CorrectTicket, DropTicket, EquipmentForm, MakeInvoice, Promise_, QuoteForm, QuoteToHire, RetireEquipment, SendInvoice, SendQuote, SignTicket, TicketForm, VoidInvoice } from "./service";
import { AddRequest, BudgetForm, CloseBudget, DecideRequest, Dispute, EditContractor, FinishRequest, ShareOrMessage, StartCount, WithdrawRequest } from "./control";
import { AddStock, BackFromRepair, CountStock, EditStock, IssueStock, SyncConflict } from "./stock";
import { AgoDip, AgoIn, AgoLog, AgoQuery, AgoServices } from "./ago";
import { AddContractor, AddInvoice, ChangeDue, MessageContractor, Payment } from "./money";
import { AddUnit, Dispose, NewManifest, Receive, Sail, Step } from "./backload";
import { ActivityDetail, Alerts, Invite, ScheduleReport, Search, Upload } from "./records";
import { parseNumber } from "@/lib/format";
import type { ReportKey } from "@/db/schema";

function AddSite() {
  const { act } = useLive();
  const [f, set] = useState({ name: "", kind: "yard", port: "" });
  return (
    <PopForm title="Add a site" submit="Add site" run={() => act("site.add", f, { done: `${f.name} added` })}>
      <Field label="Name" value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} placeholder="Onne yard" autoFocus />
      <div className="grid2"><Pick label="What it is" value={f.kind} onChange={(e) => set({ ...f, kind: e.target.value })} options={[["yard", "Yard on shore"], ["field", "Field site or rig"]]} /><Field label="Port name" value={f.port} onChange={(e) => set({ ...f, port: e.target.value })} placeholder="Onne base" /></div>
    </PopForm>
  );
}
function AddTank() {
  const { refs, act } = useLive();
  const [f, set] = useState({ siteId: refs.sites.find((s) => s.kind === "field")?.id ?? refs.sites[0]?.id ?? 0, name: "", capacity: "", litres: "" });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title="Add an AGO tank" submit="Add tank" run={async () => {
      const capacity = parseNumber(f.capacity), litres = f.litres ? parseNumber(f.litres) : 0;
      if (capacity === null || litres === null) return "Litres must be a number";
      return act("tank.add", { siteId: +f.siteId, name: f.name, capacity, litres }, { done: `${f.name} added` });
    }}>
      <div className="grid2"><Field label="Name" value={f.name} onChange={on("name")} placeholder="Tank A" autoFocus /><Pick label="Site" value={f.siteId} onChange={on("siteId")} options={refs.sites.map((s) => [s.id, s.name])} /></div>
      <div className="grid2"><Field label="Holds, in litres" value={f.capacity} onChange={on("capacity")} inputMode="decimal" /><Field label="In it now, in litres" value={f.litres} onChange={on("litres")} inputMode="decimal" placeholder="0" /></div>
    </PopForm>
  );
}

/** Shows the pop-up named in the address. */
export function Pops() {
  const q = useSearchParams();
  const { refs } = useLive();
  const { can } = refs;
  const m = q.get("m"), id = Number(q.get("id")) || undefined, to = q.get("to") ?? undefined;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (new URL(location.href).searchParams.get("m") === "search") closePop(); else openPop("search"); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const n = id ?? 0;
  const all: Record<string, [allowed: boolean, () => ReactNode]> = {
    search: [true, () => <Search />], alerts: [true, () => <Alerts />], activity: [true, () => <ActivityDetail id={n} />],
    "add-rental": [can.rentals, () => <AddRental id={id} to={to} />], "off-hire": [can.rentals, () => <OffHire id={n} />], extend: [can.rentals, () => <ExtendHire id={n} />], returned: [can.rentals, () => <MarkReturned id={n} />],
    "edit-hire": [can.rentals, () => <EditHire id={n} />], days: [can.rentals, () => <DayTypes id={n} />], rate: [can.rentals, () => <NewRate id={n} />], "cancel-hire": [can.full, () => <CancelHire id={n} />],
    share: [can.rentals, () => <ShareHire id={n} />], answer: [can.rentals, () => <Answer id={n} />], "stop-share": [can.rentals, () => <StopShare id={n} />], connect: [can.rentals, () => <InviteParty id={n} />], disconnect: [can.people, () => <StopLink id={n} />], "share-or-message": [can.rentals, () => <ShareOrMessage id={n} />],
    equipment: [can.rentals, () => <EquipmentForm id={id} />], retire: [can.full, () => <RetireEquipment id={n} back={to === "back"} />], quote: [can.money, () => <QuoteForm id={id} />], "send-quote": [can.money, () => <SendQuote id={n} />], "quote-hire": [can.rentals, () => <QuoteToHire id={n} />],
    ticket: [can.tickets, () => <TicketForm id={id} to={to} />], "sign-ticket": [can.tickets, () => <SignTicket id={n} />], "correct-ticket": [can.tickets, () => <CorrectTicket id={n} />], "drop-ticket": [can.tickets, () => <DropTicket id={n} />],
    bill: [can.money, () => <MakeInvoice id={id} />], "send-invoice": [can.money, () => <SendInvoice id={n} />], "void-invoice": [can.moneyFull, () => <VoidInvoice id={n} draft={to === "draft"} />], promise: [can.money, () => <Promise_ id={n} />], chase: [can.money, () => <Chase id={n} />], dispute: [can.money, () => <Dispute id={n} to={to} />],
    "add-request": [can.requests, () => <AddRequest />], decide: [can.approve, () => <DecideRequest id={n} />], "finish-request": [can.approve, () => <FinishRequest id={n} />], "withdraw-request": [can.requests, () => <WithdrawRequest id={n} />],
    budget: [can.moneyFull, () => <BudgetForm id={id} />], "close-budget": [can.moneyFull, () => <CloseBudget id={n} />], "start-count": [can.inventory, () => <StartCount to={to} />], "edit-contractor": [can.money, () => <EditContractor id={n} />],
    "add-stock": [can.inventory, () => <AddStock id={id} to={to ? +to : undefined} />], issue: [can.inventory, () => <IssueStock id={n} />], count: [can.inventory, () => <CountStock id={n} />], "edit-stock": [can.inventory, () => <EditStock id={n} />], repaired: [can.inventory, () => <BackFromRepair id={n} />],
    conflict: [can.inventory, () => <SyncConflict id={q.get("id") ?? ""} />],
    "ago-in": [can.ago, () => <AgoIn />], dip: [can.ago, () => <AgoDip id={id} />], "ago-log": [can.ago, () => <AgoLog id={id} to={to} />], "ago-services": [can.ago, () => <AgoServices />], query: [can.ago, () => <AgoQuery id={n} />],
    payment: [can.money, () => <Payment id={id} />], "add-invoice": [can.money, () => <AddInvoice id={id} />], due: [can.money, () => <ChangeDue id={n} />], "add-contractor": [can.money, () => <AddContractor />], message: [can.rentals, () => <MessageContractor id={n} />],
    receive: [can.sign, () => <Receive id={n} />], "new-manifest": [can.backload, () => <NewManifest />], "add-unit": [can.sign, () => <AddUnit id={n} />], checked: [can.sign, () => <Step id={n} to="checked" />], loaded: [can.sign, () => <Step id={n} to="loaded" />], sail: [can.sign, () => <Sail id={n} />], dispose: [can.sign, () => <Dispose id={n} />],
    upload: [refs.user.role !== "Viewer", () => <Upload to={to} replaces={id} />], schedule: [can.schedule, () => <ScheduleReport to={to as ReportKey} id={id} />], invite: [can.people, () => <Invite />], "add-site": [can.people, () => <AddSite />], "add-tank": [can.ago, () => <AddTank />],
  };
  const pop = m && Object.hasOwn(all, m) ? all[m] : undefined;
  if (!pop?.[0]) return null;
  return <div key={`${m}:${q.get("id")}:${to}`}>{pop[1]()}</div>;
}
