# Loadline

Rentals, stock, AGO, backload and contractor payments for an oil field. Next.js 16, React 19, React Query and MongoDB.

## Start it

```
npm install
npm run dev
```

Open http://localhost:3000 and choose **Set up your company**. The first person becomes the Super admin and invites the rest from the Team page.

There is nothing else to install. While `MONGODB_URI` is empty, Loadline downloads MongoDB once (a few hundred MB) and keeps your data in `.data/mongo` on this computer.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app while you work on it |
| `npm run build`, then `npm start` | Builds and runs it as in production. Offline pages only work this way |
| `npm run owner` | Makes a link for your owner account. See [The owner dashboard](#the-owner-dashboard) |
| `npm test` | Tests calculations, every main change, two people editing at once, emails, imports and live updates |
| `npm run typecheck` | Checks the types |
| `npm run db:reset` | Deletes the database on this computer. Stop the app first. It never touches a database in the cloud |

## Settings

Copy `.env.example` to `.env`. Every setting is explained there. Restart the app after a change.

### Database

For more than one computer, use a MongoDB in the cloud. With [MongoDB Atlas](https://www.mongodb.com/atlas):

1. Create a cluster, then a database user with a password.
2. Under Network Access, allow the address of the server that runs Loadline.
3. Choose Connect, then Drivers, and copy the address into `MONGODB_URI`. Put `/loadline` before the `?`.

Collections and indexes are made on the first start. A MongoDB you run yourself must be a replica set, because one change often touches several records. Uploaded files are kept in the same database, so they count towards its size.

### Email

Any SMTP mailbox works. The example is filled in for Hostinger:

1. Create a mailbox on your domain, such as `alerts@your-domain.com`.
2. Set `SMTP_USER` to that address, `SMTP_PASS` to its password and `MAIL_FROM` to the name and address people should see.
3. Set `APP_URL` to the address people open. Links in emails use it.
4. Restart, open Settings and choose **Send me a test**.

Until then nothing is sent. Settings shows recent emails and whether each one went out.

What Loadline sends:

| Email | When |
| --- | --- |
| Alerts | Within about a minute of stock running low, AGO nearing its minimum, a hire ending, a bill falling due, a load sailing or running late, or a paper expiring. Several at once arrive as one email |
| Morning summary | Each morning: what needs a decision, what is coming and how yesterday went |
| Scheduled reports | The day and time set on the Reports page, as PDF or Excel |
| Late invoices | To finance the day after the due date, then once a week |
| Invitations, new passwords, off-hire requests | When someone asks for them |

Everyone picks their own alerts in Settings. Nobody gets one about records their role cannot see.

### Going live

- `APP_URL` must start with `https://`. Secure cookies depend on it.
- Set `CONTACT_EMAIL` so messages from the contact page reach you, and `LEGAL_NAME` for the privacy and terms pages. Have a lawyer check both pages: they describe what the app does, but they are drafts.
- Run it on a server that stays on. Alerts and scheduled emails run inside it once a minute. If your host puts the server to sleep, set `CRON_SECRET` and call `GET /api/cron/reports` every few minutes with the header `Authorization: Bearer <CRON_SECRET>`.
- If a proxy such as Nginx sits in front, let `/api/live` and `/owner/api/live` stay open. They carry the live updates.

## The owner dashboard

`/owner` is for whoever runs Loadline, not for a company. It has its own accounts and its own sign-in, and no company role can open it.

To make the first owner account, start Loadline, then run this on the same server:

```
npm run owner
```

It prints a link that works once, within an hour. Open it and choose a password. After that, sign in at `/owner`. If you are locked out, run `npm run owner -- you@example.com` for a new password.

| Page | What it is for |
| --- | --- |
| Overview | How many companies and people there are, who is online, what needs you and how much Loadline is used |
| Companies | Every client. Add one, pause its access, give it back, keep a private note or delete it |
| People | Everybody in every company. Send a password link, make a super admin, sign out everywhere, remove or restore |
| Messages | What people wrote on the contact page |
| Notices | A line at the top of the pages of one company or all of them |
| Emails | What was sent, what failed and what waits |
| Owner log | Everything owners did |
| Settings | Your account, other owners and how the server is running |

It shows how much a client records, never the records themselves. What an owner does to a client also appears in that client's activity log. While a company is paused nobody in it can sign in, it gets no emails and nothing is deleted.

## How live editing works

- Every change goes through `/api/do` with an id made in the browser. If the connection breaks and the change is sent again, the server sees the same id and does not repeat it.
- The browser also sends the values the person started from. If someone else has changed one since, nothing is written, and the person sees both values and picks one.
- After a change, MongoDB tells the server, the server tells every open screen over `/api/live`, and React Query fetches only what is on that screen.
- The same connection carries who is online and where.
- Without a connection, field work waits in the browser and is sent in order later, with the same checks.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/app/(public)/(site)` | Front page, product pages, security, help, contact, privacy and terms. `src/lib/areas.ts` holds the product text |
| `src/app/(public)` | Sign in, set up, invitations, new password |
| `src/app/(app)` | Every signed-in page. `page.tsx` names the data and `view.tsx` shows it |
| `src/app/owner`, `src/owner` | The owner dashboard: its pages, sign-in, changes and what it reads |
| `src/actions` | Every change people can make, with its role check and log entry |
| `src/data` | Reading records for pages and reports. `views.ts` lists what each page needs, `alerts.ts` decides what is worth an email |
| `src/lib` | Calculations, dates, money, roles, emails, PDF, Excel, live updates and the offline queue |
| `src/components` | Shared parts. `live.tsx` saves and refreshes, `clash.tsx` asks when two people changed the same thing |
| `src/components/pops` | The pop-ups |
| `src/db` | The shape of the records and the connection to MongoDB |
| `src/app/globals.css`, `phone.css` | The look of the signed-in pages. Everything for screens up to 700px wide is in `phone.css` |
| `public/sw.js` | Pages kept for working offline |
| `docs/PLAN.md` | The plan this was built from |

AGO use is kept by day and service. Each day also holds its total, so the total, the services and the tanks always agree.

Money is stored in whole cents and kobo. Dates are days in Lagos time.
