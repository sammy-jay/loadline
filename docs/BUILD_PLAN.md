# Rigvara build plan

Read `CLAUDE.md` first. Build one phase at a time and stop for approval after each.

**Sell after Phase 4.** Phases 5 to 10 add value once real companies are using it. Move a feature earlier only when customers ask for it.

| Phase | What it delivers |
|---|---|
| 0 | Project set-up |
| 1 | Sign-up with company type, team, roles, activity log |
| 2 | Hires, costs, off-hire alerts, Excel import |
| 3 | Inventory, files, search, exports |
| 4 | Shared hire record and savings finder. **First version to sell** |
| 5 | Service company billing |
| 6 | Operator control |
| 7 | AGO, backload, calendar |
| 8 | Smart reports and forecasts |
| 9 | AI features |
| 10 | Site use and larger customers |

---

## Phase 0: Set-up

- Inspect the repository and report what exists, what can be kept and what is missing.
- Set up the stack, environment file, database, tests and automatic checks on every push.
- Build the app frame from the design: sidebar, top bar, key figures strip, table, detail panel, dialog, form fields, status label, and empty and error states.
- Create sample data for two linked companies: one operator and one service company.

**Done when:** the app runs from a clean checkout using the README, and checks pass.

---

## Phase 1: Sign-up, company type and team

### Sign-up flow

1. Name, work email, password. Verify the email.
2. Company name, country, time zone, currencies used (USD, NGN).
3. **"What does your company do?"**
   - **We run oil and gas fields** → operator
   - **We provide equipment or services** → service company
   - **We do both** → both sides on, with a switch between them
4. A few questions that depend on the answer:

| Operator | Service company |
|---|---|
| Onshore, offshore or both? | What do you provide: equipment, crew, transport, AGO, other? |
| How many sites? | About how many items do you hire out? |
| Do you track AGO? | Do you bill by day, by job or both? |
| Do you send items back by boat or truck? | Who sends your invoices? |
| Who do you hire from most? | Who are your main clients? |

5. First step: import an Excel file, add one hire, or explore sample data. Sample data must be clearly marked and removable in one click.

### What the answers change

Store the company type and the modules switched on. Keep these rules in one configuration file, not scattered `if` statements.

| Area | Operator | Service company |
|---|---|---|
| Home page | Money being wasted, late off-hires, bills due | Money not billed, unpaid invoices, idle equipment |
| Menu | Hires, Inventory, AGO, Backload, Bills, Contractors | Equipment, Hires, Job tickets, Invoices, Clients |
| Other party | Contractors | Clients |
| Main alert | "You are paying past the off-hire date" | "These days have not been billed" |
| First report | Late hires and their cost | Unbilled work and money owed |

A super admin can change the company type later without losing data.

### Team
- Invite by email, with expiring single-use links. Remove access without losing that person's history.
- Operator roles: super admin, manager, finance, materials, site staff, viewer.
- Service company roles: super admin, manager, finance, equipment, field staff, viewer.
- Limit people to certain sites if needed.
- Optional two-step sign-in, required for super admins.
- Activity log with filters by person, area and date, and an old and new value view.

**Done when:**
- Both company types can sign up and land on different home pages and menus.
- "Both" can switch sides.
- Tests prove that one company cannot reach another's data, and each role is blocked where it should be.

---

## Phase 2: Hires, costs and alerts

### Hires
- Fields: item or service, other party, serial number, waybill number, site, start date, planned off-hire, day rate, currency, standby rate, contract reference.
- Status: planned, on hire, ending soon, late, returned, cancelled.
- List with key figures, filters, detail panel, and a schedule chart showing used, planned and late days.
- Day types: working, standby, breakdown. Breakdown is charged at zero unless the contract says otherwise.
- Rate changes take effect from a date. Past days keep their old rate.

### Calculation rules
- By default, count the start day and the last day. Make this a company setting, with an override on each contract.
- While an item is on hire, count up to today.
- Late days are the days after the planned off-hire date.
- Cost is the sum of each day at that day's rate and type.

Use these as tests, with today as 28 December 2026:

| Hire | Start | Planned off-hire | Day rate | Days | Cost to date | Days late | Cost of late days |
|---|---|---|---|---|---|---|---|
| Crawler crane | 1 Oct 2026 | 20 Dec 2026 | $1,450 | 89 | $129,050 | 8 | $11,600 |
| Mud tanks | 1 Nov 2026 | 24 Dec 2026 | $380 | 58 | $22,040 | 4 | $1,520 |
| Forklift | 7 Dec 2026 | 5 Jan 2027 | ₦360,000 | 22 | ₦7,920,000 | 0 | ₦0 |

Also test month ends, leap days, same-day hires, rate changes and standby days.

### Alerts
- In the app and by email: 7 days before off-hire, 3 days before, on the day, and after the date.
- Group late items into one daily email. Each person chooses what they receive.
- Never send the same alert twice.

### Excel import
- Steps: upload, match columns, fix problem rows, confirm, result.
- Remember the column matching for next time.
- Catch impossible dates, text in number fields, unknown currencies and duplicates.
- Import good rows and let people download the rest. Undo is allowed until an imported row has been changed.

**Done when:** a 500-row Excel list can be imported, late hires appear with the correct cost, and all calculation tests pass.

---

## Phase 3: Inventory, files, search and exports

- **Inventory:** code, serial or batch, site, quantity, minimum level, expected stock. Add, issue, transfer, adjust with a reason, and see every movement.
- Low-stock warnings. Stock cannot go below zero without a manager's approval and a reason.
- **Files:** waybills, photos, certificates, invoices and contracts attached to any record. Check type and size, and scan for malware.
- Expiry dates on certificates, with warnings 30, 14 and 7 days before.
- **Search:** the whole app and each page, by name, serial number or waybill number.
- **Exports:** hires, costs and stock in Excel and PDF. Exports respect the person's access. Stop spreadsheet formula injection.

**Done when:** searching a waybill number finds every linked record the person may see, and exported totals match the screen.

---

## Phase 4: Shared hire record and savings finder

This is the main selling point, so build it carefully.

### Shared hire record
- Each company keeps its own private record. Only agreed fields are shared: item, serial number, site, dates, day types, agreed rate and shared files.
- Private notes, budgets, margins and other clients or contractors are never shared.
- One side proposes a start, standby, breakdown or off-hire date. The other accepts it or disagrees with a reason.
- Nothing agreed is changed silently. Show what each side says and who agreed what, and when.
- If the other company is not on Rigvara, send a secure link to confirm one record without an account.
- A company can stop sharing. Both keep a copy of what was already agreed.

### Invite the other side
- Invite a contractor or client from a hire. Their company type is filled in for them, and they can change it.
- Match an invited company to an existing one only after both sides accept.

### One-click off-hire
- The operator sends a request, with a message they can edit first. The service company confirms the date and the collection plan.
- Every step has a time stamp. Remind the other side after 24 hours.

### Savings and money finder (no AI needed)
- **Operators:** "You could save", from late hires, and hires on standby for too long.
- **Service companies:** "You could bill", from finished or running hire days that nobody has billed.
- Show how each figure was worked out, with links to the records. Never call an estimate a confirmed saving.
- When someone acts on it, record the result, so customers can see what Rigvara has really saved or recovered.

### Before selling
- Company settings, terms, privacy policy, support contact, data export and account closure.
- Daily backups, with one restore actually tested.
- Error tracking without private data, and rate limits on sign-in, invites and uploads.
- Trial and plan limits. Take payments by invoice at first.

**Done when:** the two sample companies can agree a start date, disagree on an off-hire date, settle it, and both see the same number of days and cost. Playwright covers this whole journey.

**STOP HERE. Put this in front of a pilot company before building more.**

---

## Phase 5: Service company billing

- **Equipment tracker:** what is out, where, with which client, and what is free.
- **Quotes:** create, send, accept, and turn into a hire in one click.
- **Digital job tickets:** work done, hours, people, photos, and the client's signature with name, time and place if they allow it. A signed ticket is locked, and corrections create a new version.
- **Automatic invoices:** drafted from agreed hire days, rates and signed tickets. A person checks and sends them. Support tax lines set by the company.
- **Unbilled work finder:** hire days and signed tickets not on any invoice. A day or ticket cannot be billed twice.
- **Payment chaser:** money owed by age, reminder drafts, promised payment dates, part payments.
- **Utilisation report:** days earning, days idle and income for each item.
- **Maintenance and certificates:** service dates, inspection dates, and a warning before hiring out an item whose certificate has expired.

**Done when:** a quote can become a hire, a signed ticket, an invoice and a recorded payment, and nothing can be billed twice.

---

## Phase 6: Operator control

- **Bills and balances:** contract value, certified, paid, balance and due date, in USD and NGN.
- **Invoice check by rules:** compare an invoice with agreed days, rates, standby and earlier invoices. Flag extra days, wrong rates and duplicates.
- **Requests and approvals:** site asks, a manager approves, with spending limits by role. Nobody approves their own request.
- **Budgets** by well or project, with warnings at 80% and 100%.
- **Contract limits:** warn when a contract is nearly used up or about to expire.
- **Contractor price comparison**, using only this company's own past rates.
- **Find it before you hire it:** search for a free item at the company's other sites.
- **Idle equipment:** items on hire that have been on standby or unused for a set number of days.
- **Dispute room:** the invoice, hire record, files and messages for one bill, shared by both sides.
- **Audit pack:** every document and log entry for a contract in one download.

**Done when:** an invoice with two extra days is flagged with the exact amount, and can be disputed and settled in the app.

---

## Phase 7: AGO, backload and calendar

### AGO
- Tanks with capacity and minimum level. Record AGO received, used, moved and dipped.
- Compare supplier litres with the dip. Set an allowed difference.
- Test: opening 30,400 L, plus 40,000 L received, less 8,400 L used, gives 62,000 L. A dip of 61,350 L shows a loss of 650 L.
- Flag short supply and unusual daily use. Say "difference", never "theft".

### Backload
- Manifest with units, contents, owner, weight, reason (waste, return, repair, off-hire), vessel or truck.
- Steps: packed, checked, loaded, travelling, received.
- On departure, move stock to "in transit". On receipt, add only what arrived. Record missing and damaged items.
- An off-hire item creates an off-hire request. It does not end the hire until the other side agrees.
- **Waste tracking** from site to disposal, with papers attached.

### Calendar
- Month and week views of hires, stock, backload, bills, AGO and certificates, with a summary for each day.

**Done when:** sending and receiving a backload gives the right stock at both sites, including when one item is missing.

---

## Phase 8: Smart reports and forecasts

Use clear calculations here, not AI.

- **Cost forecast:** the likely hire bill for this month and next.
- **Income forecast** for service companies.
- **Stock and AGO forecast:** the date each will run out, based on recent use.
- **Hire or buy:** when hiring has cost more than a purchase price the user enters.
- **Contractor score:** billing differences, late collection and expired papers.
- **Client score** for service companies: how late each client pays and how often it disputes.
- **Report builder** in PDF and Excel, with scheduled emails.

Show the method and the amount of data behind each forecast. Show nothing when there is too little data. Scores are private to the company that sees them.

**Done when:** each forecast can be traced to its records and has tests using known numbers.

---

## Phase 9: AI features

Follow the AI rules in `CLAUDE.md`. Build in this order:

1. **Invoice reader:** reads a PDF or photo and fills in the fields. The Phase 6 rules then do the checking.
2. **Waybill reader:** a photo fills in the stock form.
3. **Mismatch finder:** lines up the invoice, job ticket and hire record, and explains each difference.
4. **Monday report:** one page on what changed, what it cost and what to do. All figures come from code.
5. **Message writer:** drafts off-hire requests, invoice queries and payment reminders.
6. **Ask Rigvara:** answers questions such as "What did we spend on cranes in November?" It uses a fixed set of safe, read-only queries, never free-form SQL.

Collect at least 30 sample documents, including poor photos, and measure how often each field is read correctly. Show the result before release.

**Done when:** every AI result can be checked against its source, nothing is saved without confirmation, and a document containing "ignore your instructions" has no effect.

---

## Phase 10: Site use and larger customers

- **Installable phone version** for site staff: stock, AGO, tickets and backload with photos.
- **Offline use:** save on the phone, send later, and ask which value to keep when two people changed the same record. Never overwrite silently.
- **QR codes** to open or move an item.
- **Stock counts** with differences and approval.
- **WhatsApp alerts** through the official business service, only for people who agreed to receive them.
- **Accounting links**, starting with Excel formats, then Sage or SAP when a paying customer needs one.
- **Single sign-on** for larger companies.

**Done when:** a phone with no signal can record stock and AGO, reconnect, and lose nothing.

---

## Decisions to ask me about

Ask when the phase needs them, and suggest a default:

1. Final product name and domain
2. Login, email, file storage and hosting providers
3. Plans and prices for each company type
4. Tax rules for invoices, to be confirmed by an accountant
5. How long to keep files and logs
6. AI provider and monthly spending limit
7. Where data is stored, and what Nigerian data protection law requires, to be confirmed by a professional
