/** Where someone is, in words, for the people they work with. */
const PAGES: [RegExp, string][] = [
  [/^\/overview/, "Overview"], [/^\/calendar/, "Calendar"], [/^\/rentals/, "Rentals"], [/^\/inventory/, "Inventory"], [/^\/ago/, "AGO tracker"], [/^\/backload\/\d+/, "A manifest"], [/^\/backload/, "Backload"],
  [/^\/service-charges/, "Service charges"], [/^\/contractors\/\d+/, "A contractor"], [/^\/contractors/, "Contractors"], [/^\/files\/\d+/, "A file"], [/^\/files/, "Files"], [/^\/reports/, "Reports"],
  [/^\/activity/, "Activity log"], [/^\/team/, "Team"], [/^\/settings/, "Settings"], [/^\/billing/, "Billing"], [/^\/import/, "Importing from Excel"], [/^\/sync/, "Offline changes"],
];
const DOING: Record<string, string> = {
  "add-rental": "Adding a rental", "off-hire": "Asking for off-hire", extend: "Extending a hire", returned: "Returning a rental", "add-stock": "Adding stock", issue: "Issuing stock", count: "Counting stock", "edit-stock": "Changing a material", repaired: "Putting repairs back",
  conflict: "Settling two counts", "ago-in": "Recording AGO in", dip: "Recording a dip", "ago-log": "Recording AGO use", "ago-services": "Changing the AGO services", query: "Writing a query", payment: "Recording a payment", "add-invoice": "Adding an invoice", due: "Changing a due date",
  "add-contractor": "Adding a contractor", message: "Writing a message", receive: "Receiving a load", "new-manifest": "Starting a manifest", "add-unit": "Adding a unit", checked: "Checking a load", loaded: "Loading", sail: "Signing a load", upload: "Uploading files", schedule: "Scheduling a report",
  invite: "Inviting someone", "add-site": "Adding a site", "add-tank": "Adding a tank",
};
export const pageOf = (path: string) => PAGES.find(([r]) => r.test(path))?.[1] ?? "Loadline";
export const doing = (pop: string): string | null => (Object.hasOwn(DOING, pop.split(":")[0]) ? DOING[pop.split(":")[0]] : null);
