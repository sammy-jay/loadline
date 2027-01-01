# Rigvara build plan

Rigvara tracks what an oil field has on hire, in stock, in its tanks and on the boat.
The design is a 47-artboard canvas, "Rigvara operator design". This plan turns it into a working app.

## Decisions

| Topic | Choice | Why |
| --- | --- | --- |
| App | Next.js App Router, React, TypeScript | One codebase for the landing page, app and API |
| Data | MongoDB. A local copy runs by itself when `MONGODB_URI` is empty | Runs with no setup, same database in production |
| Live updates | React Query for what is on screen, one open connection per browser that says when to fetch again | No refreshing, and only the changed page is read |
| Editing together | Each change carries the values it started from. A clash is shown to the person, never settled quietly | Nobody loses what they entered |
| Email | Any SMTP mailbox. Emails are written to the database first, then sent, and tried again if the mailbox is down | No alert is lost, and the mailbox can change |
| Money | Whole cents and kobo, in the currency billed. The exchange rate is only used for combined totals | Matches the Settings screen |
| Sign-in | Email and password, server-side sessions | No outside service needed |
| Payments | Paystack and Stripe pages, with Rigvara keeping the paid-until date itself | No card numbers here, and one rule for both providers and for bank transfers |
| Changes | Every write goes through one endpoint, `/api/do`, with a client id | Lets the same change run online, or wait offline and be sent once |
| Styling | Plain CSS with the design's own values | Closest match to the design |

## Stages

1. Foundation: design tokens, icons, menu, header, tables, pop-ups, database
2. Getting in: landing page, sign in, company set-up, invites, password reset
3. Daily view: Overview, Calendar (month and week), Search, Alerts
4. Field: Rentals, Inventory, AGO tracker, Backload
5. Money: Service charges, Contractors
6. Records: Files, Reports (PDF, Excel, scheduled), Activity log, Excel import with undo
7. Company: Team, roles, Settings
8. Offline: saved copy, waiting changes, conflict decisions
9. Together: live updates, who is online, clashes, email alerts and the morning summary
10. Phones and tablets: bottom bar, lists in place of tables, pop-ups from the bottom
11. Owner dashboard: every company and person, pausing, notices, messages, emails and an owner log, with its own sign-in
12. Billing: a monthly price per company, Paystack and Stripe, renewals, reminders, read-only when unpaid, and a Billing page for companies and for the owner
13. Checks: calculation tests, end-to-end tests, screenshot comparison with the design
14. The larger plan in `BUILD_PLAN.md`: service companies, shared hire records, equipment, job tickets, quotes, invoices, disputes, savings, requests, budgets, stock counts, labels, guest links, second sign-in step, export, backup and the assistant

## Not built yet

- WhatsApp alerts, single sign-on and direct links to accounting software (Excel and CSV files only)
- Other time zones: every company runs on `Africa/Lagos`
- Virus scanning of uploaded files
- The assistant has only been tested against a stand-in service, and its reading has not been measured on real papers

## Before real use

- Set `MONGODB_URI`, `APP_URL`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM`. The README says where each one comes from
- Set the Paystack or Stripe keys, pay once with a test card, then switch to live keys and press Start charging
- Set `CONTACT_EMAIL` and `LEGAL_NAME`, and have the privacy and terms pages checked
