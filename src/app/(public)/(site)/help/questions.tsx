import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import type { Question } from "../questions";

const L = (href: string, text: string) => <Link href={href}>{text}</Link>;
const offline: Question = { q: "Does it work on the rig without a connection?", a: <p>Yes, once you have opened {APP_NAME} on that phone or laptop with a connection. The main pages open from a saved copy, and stock, AGO and backload changes wait there until they can be sent. {L("/product/offline", "See what works offline")}.</p> };
const excel: Question = { q: "Can I bring in my Excel files?", a: <p>Yes. You can import stock, hires and contractors from Excel. {APP_NAME} matches the columns, shows the rows that need a fix and lets you undo the import, as long as the records have not been used since.</p> };
const currency: Question = { q: "Can I use naira and dollars together?", a: <p>Yes. Each contractor is billed in one currency and those amounts are never converted on record. Combined totals use the exchange rate you set, and the log keeps every change of rate.</p> };
const roles: Question = { q: "Can I stop some people from seeing money?", a: <p>Yes. The Field role has no access to bills, and only Finance, Managers and Super admins can record payments. {L("/security", "See all six roles")}.</p> };
/** The four shown on the front page. */
export const COMMON = [offline, excel, currency, roles];

export const TOPICS: { id: string; title: string; list: Question[] }[] = [
  { id: "start", title: "Getting started", list: [
    { q: "How do I set up my company?", a: <ol><li>Open {L("/set-up", "Set up your company")} and fill in your company, your field and your first site.</li><li>Pick the currencies you pay in.</li><li>Follow the list on the overview: sites, stock, contractors, hires, AGO tanks and your team.</li></ol> },
    excel,
    { q: "How do I invite my team?", a: <p>Open Team and choose Invite. Pick a role and, if you like, the site they work at. The invitation link works once and lasts 7 days. You can send it again from the same page.</p> },
    { q: "We hire out equipment. Is this for us too?", a: <p>Yes. When you set up your company, choose that you provide equipment or services. You then get pages for equipment, quotes, job tickets and invoices. A company that does both can switch between the two sides. {L("/product/service", "See the pages for service companies")}.</p> },
    { q: "What should I add first?", a: <p>Start with what costs you the most to lose track of. For most fields that is what is on hire, because every day past off-hire is charged.</p> },
  ] },
  { id: "daily", title: "Daily work", list: [
    { q: "How do I record AGO at the end of the day?", a: <p>Open the AGO tracker and choose Record today&rsquo;s use. Fill in the litres for each service, add a note where it helps, and save. You can also type straight into the sheet or paste a block from Excel. A tank reading is optional.</p> },
    { q: "Can I change the services on the AGO sheet?", a: <p>Yes. Choose Edit services on the AGO tracker. A service you remove leaves the form but keeps its past days.</p> },
    { q: "How do I send a backload?", a: <ol><li>Start a manifest and add each unit with its weight and reason.</li><li>Mark it as checked, then as loaded.</li><li>Sign it with the arrival time. Returns and repairs leave the site&rsquo;s stock.</li><li>The yard receives it and marks anything missing.</li></ol> },
    { q: "I made a mistake. Can I undo it?", a: <p>Open the entry in the activity log. Changes that can be put back, such as an off-hire date, have a button there. For anything else, record the correction. The log keeps both.</p> },
  ] },
  { id: "sharing", title: "Sharing a hire", list: [
    { q: "What does the other company see?", a: <p>The item, its serial number, the site, the dates, the day types and the agreed rate. Your notes, budgets, files and other companies are never shown. {L("/product/shared", "More about sharing")}.</p> },
    { q: "Does the other company need an account?", a: <p>No. They can answer about one hire from a secure link in the email. With an account, the hire also shows in their own books.</p> },
    { q: "What if we do not agree on a date?", a: <p>Each side can answer with another date and a reason. Nothing changes until both say yes, and every answer stays on the record.</p> },
  ] },
  { id: "offline", title: "Working offline", list: [
    offline,
    { q: "How do I know my changes were sent?", a: <p>The bottom of the menu says All changes saved, or how many are still to be sent. Select it to see each one.</p> },
    { q: "What if two people change the same stock?", a: <p>{APP_NAME} does not guess. It shows both numbers and who recorded them. Pick one, or ask for a new count.</p> },
    { q: "Can I sign out while changes are waiting?", a: <p>Wait for the connection first. Signing out removes the saved copy and any change that has not been sent, and {APP_NAME} warns you before it does.</p> },
  ] },
  { id: "together", title: "Alerts and teamwork", list: [
    { q: "Which emails will I get?", a: <p>Open Settings and look under your emails. You start with what is usual for your role, and you can switch each kind on or off. The morning summary can come every day, on weekdays only or not at all.</p> },
    { q: "How do I know who else is working?", a: <p>Colleagues who are online show at the top of the page in soft colours, each with a green dot. Your own mark is the solid blue one in the corner. Select your colleagues to see which page each person is on. When someone has the same form open as you, the form says so.</p> },
    { q: "What if someone changes what I am editing?", a: <p>Fields you have not touched follow their change. If you both changed the same field, you see both values before anything is saved, and you pick one.</p> },
    { q: "Do I need to refresh or press save?", a: <p>You never need to refresh. Cells, settings and file details save when you leave the field. Forms save when you press their button, and warn you if you close them with something typed.</p> },
  ] },
  { id: "money", title: "Money and reports", list: [
    currency,
    { q: "Why can I not record a payment?", a: <p>Each role has an approval limit. Managers can record payments up to $25,000 and Finance up to $10,000, or the same value in naira. A Super admin has no limit.</p> },
    { q: `Does ${APP_NAME} pay contractors?`, a: <p>No. It records what is owed and what you have paid. The payment itself is made through your bank.</p> },
    { q: "A bill does not match our days. What now?", a: <p>Open the bill. Days, rates and earlier bills are compared with your own hire record, and each difference has an amount. Choose Dispute it, and settle it on the same page.</p> },
    { q: "Can I take all our data out?", a: <p>Yes. A Super admin can download everything from Settings, as one ZIP with a spreadsheet for each kind of record and every file you uploaded.</p> },
    { q: "How do I get a report every Monday?", a: <p>Open Reports and choose Schedule a report. Pick the report, the day, the time, the format and who receives it.</p> },
  ] },
  { id: "paying", title: `Paying for ${APP_NAME}`, list: [
    { q: `What does ${APP_NAME} cost?`, a: <p>One monthly price for your whole company, with free days at the start. {L("/pricing", "See the price")}.</p> },
    { q: "How do I pay?", a: <ol><li>Open Billing in the menu. Super admins and Finance can see it.</li><li>Choose how many months, and Paystack or Stripe.</li><li>Pay on their page. You come back to {APP_NAME}, and the receipt is under Payments.</li></ol> },
    { q: "How do I stop the monthly renewal?", a: <p>Open Billing and choose Stop renewal. The card is forgotten and not charged again. You keep what you have paid for.</p> },
    { q: `Why is ${APP_NAME} read-only?`, a: <p>The last payment ran out some days ago. Your records are all there and can be opened and exported. Recording starts again the moment a Super admin or Finance pays on the Billing page. Changes made offline wait on that device until then.</p> },
  ] },
  { id: "access", title: "Accounts and access", list: [
    { q: "I forgot my password", a: <p>Open {L("/forgot", "Choose a new password")} and enter your work email. The link works for one hour. If nothing arrives, check the address with whoever invited you.</p> },
    { q: "My account is locked", a: <p>Five wrong passwords lock an address for 15 minutes. Wait, or choose a new password.</p> },
    roles,
    { q: "Someone has left the company. What do I do?", a: <p>A Super admin can remove them on the Team page. Their access stops at once and their history stays.</p> },
  ] },
];
