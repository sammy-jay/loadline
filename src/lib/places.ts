import { APP_NAME } from "@/lib/app";
/** Where someone is, in words, for the people they work with. */
const PAGES: [RegExp, string][] = [
  [/^\/overview/, "Overview"], [/^\/calendar/, "Calendar"], [/^\/rentals/, "Hires"], [/^\/inventory\/counts/, "Counting stock"], [/^\/inventory/, "Inventory"], [/^\/ago/, "AGO tracker"], [/^\/backload\/\d+/, "A manifest"], [/^\/backload/, "Backload"],
  [/^\/service-charges/, "Bills"], [/^\/bills/, "A bill"], [/^\/savings/, "Savings"], [/^\/budgets/, "Budgets"], [/^\/requests/, "Requests"], [/^\/equipment/, "Equipment"], [/^\/tickets/, "Job tickets"], [/^\/quotes/, "Quotes"], [/^\/contractors\/\d+/, "A company"], [/^\/contractors/, "Companies"], [/^\/files\/\d+/, "A file"], [/^\/files/, "Files"], [/^\/reports/, "Reports"],
  [/^\/activity/, "Activity log"], [/^\/team/, "Team"], [/^\/settings/, "Settings"], [/^\/billing/, "Billing"], [/^\/import/, "Importing from Excel"], [/^\/sync/, "Offline changes"],
];
const DOING: Record<string, string> = {
  "add-rental": "Adding a hire", "off-hire": "Asking for off-hire", extend: "Extending a hire", returned: "Returning a hire", "add-stock": "Adding stock", issue: "Issuing stock", count: "Counting stock", "edit-stock": "Changing a material", repaired: "Putting repairs back",
  conflict: "Settling two counts", "ago-in": "Recording AGO in", dip: "Recording a dip", "ago-log": "Recording AGO use", "ago-services": "Changing the AGO services", query: "Writing a query", payment: "Recording a payment", "add-invoice": "Adding an invoice", due: "Changing a due date",
  "add-contractor": "Adding a company", message: "Writing a message", receive: "Receiving a load", "new-manifest": "Starting a manifest", "add-unit": "Adding a unit", checked: "Checking a load", loaded: "Loading", sail: "Signing a load", upload: "Uploading files", schedule: "Scheduling a report",
  invite: "Inviting someone", "add-site": "Adding a site", "add-tank": "Adding a tank",
  "edit-hire": "Changing a hire", days: "Marking standby days", rate: "Changing a rate", "cancel-hire": "Cancelling a hire", share: "Sharing a hire", answer: "Answering another company", "stop-share": "Ending a share", connect: "Inviting a company", disconnect: "Disconnecting a company", "share-or-message": "Following up a late hire",
  equipment: "Writing down equipment", retire: "Retiring equipment", quote: "Writing a quote", "send-quote": "Sending a quote", "quote-hire": "Turning a quote into hires", ticket: "Writing a job ticket", "sign-ticket": "Getting a job ticket signed", "correct-ticket": "Correcting a job ticket", "drop-ticket": "Removing a draft",
  bill: "Making an invoice", "send-invoice": "Sending an invoice", "void-invoice": "Cancelling an invoice", promise: "Writing down a promise to pay", chase: "Chasing a payment", dispute: "Disputing a bill", "add-request": "Asking for something", decide: "Deciding on a request", "finish-request": "Finishing a request", "withdraw-request": "Taking a request back",
  budget: "Setting a budget", "close-budget": "Closing a budget", "start-count": "Starting a count", "edit-contractor": "Changing a company",
};
export const pageOf = (path: string) => PAGES.find(([r]) => r.test(path))?.[1] ?? APP_NAME;
export const doing = (pop: string): string | null => (Object.hasOwn(DOING, pop.split(":")[0]) ? DOING[pop.split(":")[0]] : null);
