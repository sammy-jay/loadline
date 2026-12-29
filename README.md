# Loadline

Rentals, stock, AGO, backload and contractor payments for an oil field. Next.js 16, React 19, Drizzle and Postgres.

## Start it

```
npm install
npm run dev
```

Open http://localhost:3000. There is nothing else to install: without `DATABASE_URL`, data is kept in `.data/pg`.

`.env` ships with the sample company switched on. Sign in with `tari@marlinridge.example` and `loadline-demo`. The other people use the same password: `nkem` (Finance), `dayo` (Manager), `sola` (Materials), `ebi` (Field) and `amara` (Viewer), all `@marlinridge.example`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app while you work on it |
| `npm run build`, `npm start` | Builds and runs it as in production. Offline pages only work this way |
| `npm test` | Tests the calculations, every main change, imports and scheduled emails |
| `npm run typecheck` | Checks the types |
| `npm run db:reset` | Deletes the local database. Stop the app first |
| `npm run db:generate` | Writes a migration after `src/db/schema.ts` changes |
| `npm run sample` | Writes `samples/Okun stock 2026.xlsx` for trying the import |

## Go live

1. Remove `DEMO_DATA` and `DEMO_NOW`. The first stops the sample company being added to an empty database. The second stops the clock on 28 December 2026. Start with a new database, because the sample accounts have a published password.
2. Set `DATABASE_URL` to a Postgres database. Tables are created on the first start.
3. Set `APP_URL` to the public `https://` address. Links in emails and secure cookies depend on it.
4. Set `SMTP_URL` and `MAIL_FROM`. Until then emails are kept in the `messages` table and not sent.
5. Set `CRON_SECRET` and call `GET /api/cron/reports` every 15 minutes with the header `Authorization: Bearer <CRON_SECRET>`. It sends scheduled reports and weekly reminders about late invoices.
6. Uploads are written to `storage/`, or to `STORAGE_DIR`. Use a disk that survives a deploy, or change `src/lib/storage.ts` to use object storage.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/app/(public)` | Landing page, sign in, set up, invitations |
| `src/app/(app)` | Every signed-in page. `page.tsx` loads the data and `view.tsx` shows it |
| `src/actions` | Every change people can make, with its role check and log entry |
| `src/data` | Reading and combining records for pages and reports |
| `src/lib` | Calculations, dates, money, roles, PDF, Excel and the offline queue |
| `src/components/pops` | The pop-ups |
| `src/db` | Tables, migrations runner and sample company |
| `public/sw.js` | Pages kept for working offline |
| `docs/PLAN.md` | The plan this was built from |

AGO use is kept by day and service in `ago_uses`. `ago_days` holds each day's total, so the total, the services and the tanks always agree. The columns of the daily sheet live in `ago_services` and are edited in the app.

Money is stored in whole cents and kobo. Dates are days in Lagos time.
