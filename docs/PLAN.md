# Loadline build plan

Loadline tracks what an oil field has on hire, in stock, in its tanks and on the boat.
The design is a 47-artboard canvas, "Loadline operator design". This plan turns it into a working app.

## Decisions

| Topic | Choice | Why |
| --- | --- | --- |
| App | Next.js App Router, React, TypeScript | One codebase for the landing page, app and API |
| Data | Postgres through Drizzle. PGlite (Postgres in a local folder) when `DATABASE_URL` is empty | Runs with no setup, same SQL in production |
| Money | Whole cents and kobo, in the currency billed. The exchange rate is only used for combined totals | Matches the Settings screen |
| Sign-in | Email and password, server-side sessions | No outside service needed |
| Changes | Every write goes through one endpoint, `/api/do`, with a client id | Lets the same change run online, or wait offline and be sent once |
| Styling | Plain CSS with the design's own values | Closest match to the design |

## Stages

1. Foundation: design tokens, icons, menu, header, tables, pop-ups, database, sample company
2. Getting in: landing page, sign in, company set-up, invites, password reset
3. Daily view: Overview, Calendar (month and week), Search, Alerts
4. Field: Rentals, Inventory, AGO tracker, Backload
5. Money: Service charges, Contractors
6. Records: Files, Reports (PDF, Excel, scheduled), Activity log, Excel import with undo
7. Company: Team, roles, Settings
8. Offline: saved copy, waiting changes, conflict decisions
9. Checks: calculation tests, end-to-end tests, screenshot comparison with the design

## Before real use

- Set `DATABASE_URL`, `SMTP_URL`, `APP_URL` and `CRON_SECRET`, and remove `DEMO_NOW` and `DEMO_DATA`
- Move uploaded files from the local `storage` folder to shared storage if more than one server runs
