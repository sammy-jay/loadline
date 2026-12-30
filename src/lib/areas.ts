import type { IconName } from "@/components/icons";
import type { Section } from "./roles";

export type Area = {
  slug: string; name: string; icon: IconName; line: string; title: string; lead: string; alt: string; section?: Section;
  /** Which part of the sea drawing sits beside the title. */
  view: string; points: [string, string][];
};

/** The parts of Loadline, as the public pages describe them. Every line here is something the app does. */
export const AREAS: Area[] = [
  {
    slug: "rentals", name: "Rentals", icon: "timer", line: "Day rates, off-hire dates and overruns", section: "Rentals", view: "0 38 150 108",
    title: "Know the day a hire starts costing you extra", lead: "Every crane, tank and welding set on hire, with its day rate, its off-hire date and what it has cost so far.",
    alt: "The rentals page. A crawler crane is 10 days past off-hire and has cost $14,500 since that date.",
    points: [
      ["The overrun, in money", "An item past its off-hire date shows how many days over it is and what those days have cost."],
      ["A warning before the date", "Items that end soon turn yellow, and every off-hire date is on the calendar. You set how many days ahead."],
      ["Off-hire requests by email", "Loadline drafts the message to the contractor. Read it, change it if you need to, and send it from the same page."],
      ["Extensions with a reason", "The log keeps the old date, the new date, the reason and what the change adds to the planned cost."],
      ["A list or a schedule", "Switch between a table of every item and a timeline of when each one started and should end."],
      ["Hires that end at the yard gate", "When an off-hire unit comes back on a backload and the yard signs for it, its rental ends by itself."],
    ],
  },
  {
    slug: "inventory", name: "Inventory", icon: "box", line: "Stock at every yard and rig", section: "Inventory", view: "0 66 104 75",
    title: "One stock count for the yard, the rig and the boat", lead: "See what each site holds, what is below its minimum and what is already on the way.",
    alt: "The inventory page. Hydraulic hose is picked, with 52 metres on hand against a minimum of 30.",
    points: [
      ["Minimums you can see", "Each material shows its count against the minimum you set. Low items join the list of decisions."],
      ["What is on the way", "Expected deliveries and backloads sit next to the count, with the day they are due."],
      ["Issue it or send it on", "Issue stock to a crew, or send it to another site, where it shows as expected until it is checked in."],
      ["Counts that settle arguments", "If two people change the same stock, both numbers are shown. Pick one, or ask for a new count."],
      ["Parts at repair", "Items sent for repair leave the count but stay on the record until they come back."],
      ["Found by serial or waybill", "Search by name, serial, batch or waybill number and go straight to the record."],
    ],
  },
  {
    slug: "ago", name: "AGO tracker", icon: "fuel", line: "Litres used by each service, every day", section: "AGO tracker", view: "392 16 167 120",
    title: "See which service used the AGO, day by day", lead: "At the end of the day, write down what the generator, the cranes, the trucks and the cleaning used. Loadline keeps the sheet.",
    alt: "The AGO sheet for December. Services run across the top, days run down the side, and each cell holds the litres used.",
    points: [
      ["One form for the whole day", "Enter every use at once, such as 200 L for a crane and 30 L for cleaning the mud pit, each with a note."],
      ["A sheet you already know", "Services across, days down. Type into the cells, move with the arrow keys or paste a block from Excel."],
      ["Your own services", "Start with six common ones. Add, rename, reorder or remove them to match your field."],
      ["Use over time", "Daily bars for the whole field and a small chart for each service show where the litres went."],
      ["The day you run low", "From recent use, Loadline works out the day the tanks will reach the minimum you set."],
      ["Deliveries that fall short", "When a tank check after a delivery reads low, the missing litres are flagged so you can query the supplier."],
    ],
  },
  {
    slug: "backload", name: "Backload", icon: "ship", line: "Manifests from the rig to the yard", section: "Backload", view: "176 18 232 167",
    title: "One manifest from the rig floor to the yard gate", lead: "Pack it, check it, load it, sign it and receive it. The stock changes as the load moves.",
    alt: "A backload manifest with its deck plan, the units on board and what each one does to the inventory.",
    points: [
      ["Every unit accounted for", "Each skip, basket or container has a number, a weight, an owner and a reason: waste, return, repair or off-hire."],
      ["Checked before it is lifted", "A load cannot be loaded until it is checked, and cannot sail until it is loaded and signed."],
      ["A deck plan and a total weight", "See the units in order with their weights, and the total for the boat."],
      ["Signing moves the stock", "When the load is signed, returns and repairs leave the rig’s stock. Nobody types them twice."],
      ["Received, with anything missing", "The yard ticks what arrived and marks what is missing or damaged. The rest goes into stock."],
      ["A copy for the vessel", "Print the manifest from the same page."],
    ],
  },
  {
    slug: "bills", name: "Bills and contractors", icon: "receipt", line: "What you owe, in naira and dollars", section: "Service charges", view: "252 58 118 85",
    title: "Know what you owe, to whom and by when", lead: "Invoices stay in the currency they came in. Totals are combined at the rate you set.",
    alt: "The service charges page. $222,000 is outstanding, and Kestrel Lifting is 18 days late.",
    points: [
      ["Late, soon and later", "See what is overdue, what falls due in seven days and what comes after."],
      ["Part payments", "Record each payment with its bank reference. The balance follows."],
      ["Approval limits", "A role can only record payments up to its limit. Anything larger goes to someone who can approve it."],
      ["Contract value used", "Each contractor shows how much of the contract has been certified, paid and is left."],
      ["Reminders to finance", "Late invoices are raised with your finance people the day after they fall due, then once a week."],
      ["Contractor papers", "Permits and certificates sit with the contractor. Missing and expiring ones are flagged."],
    ],
  },
  {
    slug: "reports", name: "Reports and records", icon: "chart", line: "PDF, Excel, files and the log", view: "428 14 126 91",
    title: "Send the month’s figures without copying them out", lead: "Six reports come straight from the records, as a PDF or an Excel file, whenever you ask or on a schedule.",
    alt: "The reports page, with six ready-made reports and three that are sent automatically.",
    points: [
      ["Six ready-made reports", "Monthly operations, rentals and overruns, contractor statement, stock, AGO by service, and backload and waste."],
      ["Build your own", "Pick the dates and the parts you want, then download it as a PDF or an Excel file."],
      ["Sent on a schedule", "Choose who gets a report, and send it every day, every Monday or on the first of the month."],
      ["Files beside the record", "Waybills, photos, certificates and invoices stay with the rental, load or contractor they belong to."],
      ["Every change on record", "The activity log shows who changed what, when, and the value before and after."],
      ["One search for everything", "Press Ctrl K and type a name, serial or waybill to find any record you are allowed to see."],
    ],
  },
  {
    slug: "together", name: "Alerts and teamwork", icon: "bell", line: "Emails, and who else is online", view: "392 16 167 120",
    title: "Hear about it early, and work on it together", lead: "Loadline emails the right people when something runs low, happens or is about to. In the app, everyone sees each change as it is made.",
    alt: "The AGO tracker with three colleagues online. A list shows who they are and which page each one is on.",
    points: [
      ["An email when it matters", "Low stock, AGO close to its minimum, a hire about to end, a bill about to fall due, a load that sails or arrives late."],
      ["A summary every morning", "One email with what needs a decision today, what is coming this week and how yesterday went."],
      ["Only what concerns you", "Each person picks their emails. Nobody gets one about records their role cannot see."],
      ["See who is online", "Colleagues who are working now show at the top of every page, with the page they are on."],
      ["No refreshing", "A change on one screen shows on the others within moments, and each change is saved as you make it."],
      ["Nobody overwrites anybody", "If two people change the same thing, both values are shown and the second person chooses. The rest is kept from both."],
    ],
  },
  {
    slug: "offline", name: "Working offline", icon: "offline", line: "For rigs and vessels with a weak link", view: "392 16 167 120",
    title: "Keep recording when the link drops", lead: "Loadline keeps a copy on the phone or laptop you use. Changes wait there and are sent when the connection returns.",
    alt: "The offline changes page, with two stock changes waiting to be sent.",
    points: [
      ["The main pages still open", "Overview, calendar, rentals, inventory, AGO, backload, contractors and files open from the saved copy."],
      ["The field work still saves", "Add, issue and count stock, record AGO, check loads and add photos without a connection."],
      ["You can see what is waiting", "The menu shows how many changes are still to be sent, and one page lists them all."],
      ["Sent once, in order", "Changes go out in the order you made them, with the time you made them. A change is never counted twice."],
      ["Two counts, one decision", "If someone else changed the same stock while you were away, you choose which count to keep."],
      ["You choose what is kept", "Keep every site or only yours, and pick how far back the records go."],
    ],
  },
];
export const areaOf = (slug: string) => AREAS.find((a) => a.slug === slug);
