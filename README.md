# Field timesheets that survive a dead signal

A small demo of an app that works without a connection. A crew lead records hours on site, the phone keeps them, and they reach the office when the signal comes back. Nothing gets lost or counted twice, and nobody's correction is overwritten without asking.

![A day's sheet without a signal: each person's day as a strip that fills with activities, and one change waiting on the device](docs/sheet.png)

| Two versions, one choice | Made for a phone first |
| --- | --- |
| ![The hours of one person as the lead typed them, next to the office's](docs/conflict.png) | ![The hours of one person and a conflict on a phone, in Spanish and dark mode](docs/phone.png) |

## The problem

Construction crews work where the signal doesn't reach. Hours get written on paper and typed again later, or an app loses them halfway. When two people correct the same hours, the last one to save wins and the other never finds out.

## What to try

1. Sign in as Marco, the crew lead, and turn off the signal in the bar at the top.
2. Open Thursday's sheet and fill in Rosa's and Luis's hours. Send the sheet, and reload the page if you like: it's all still there.
3. Press "Correct those hours as the office", then turn the signal back on. One person's hours stop, because there are two versions.
4. Choose one in the outbox. The sheet goes out on its own.
5. Continue as Elena, the coordinator, to approve it and read its history.

The app is in English and Spanish, with a light and a dark mode.

## How it works

```
 phone                                              server
┌───────────────────────────────┐                  ┌──────────────────────────┐
│ screens ◀── last known sheets │ ◀── new state ── │ sheets, entries, history │
│    │              +           │                  │            ▲             │
│    └──▶ queue of changes ─────┼──── changes ───▶ │ same transaction         │
│         (IndexedDB)           │                  │            ▼             │
│ service worker: the app itself│                  │ IDs already received     │
└───────────────────────────────┘                  └──────────────────────────┘
```

1. **Write here first.** Every tap goes to the browser's database. The screens read from there, so they work the same with or without a signal.
2. **Send later.** Each change has an ID made on the phone and the version of the entry the person was looking at.
3. **Repeat safely.** The server stores the ID in the same transaction as its effect. If the answer gets lost, sending the change again does nothing.
4. **Ask when in doubt.** If the entry moved to another version in the meantime, the change stops and the person chooses.

The hours by activity have to match the time clock before a sheet can go out. The phone checks it, and the server checks it again with the same code.

## Decisions and tradeoffs

- **A person settles a conflict, not the clock.** "The last one wins" is less work, but it erases someone's correction without telling them.
- **Conflicts are found per entry and settled per person.** An entry is one person, one day and one activity. When one stops, the rest of that person's day waits with it, so the choice is between two whole days that add up. The rest of the crew goes through.
- **A sheet waits for its hours.** If it was sent without a signal, it goes up last, and stays on hold while something in it is unsettled.
- **"Not confirmed" is a state of its own.** When a change left and no answer came back, the app says so. It can't be taken back any more, only repeated.
- **The queue outlives the session.** If it ends in the field, the app keeps working and asks to sign in later. Signing out with unsent changes gives a warning first.
- **A web app, not a store app.** Anyone can try it from a link. The cost is that a browser can clear its storage, so the app asks it to keep the data and always shows what hasn't gone out.
- **It asks for news every 15 seconds** instead of keeping a connection open. That is simpler, and enough for a sheet per day.
- **The office needs a connection.** Only the crew lead's side works offline.

## Run it

You need Node 24 or later.

```bash
npm install
npm run dev
```

Open http://localhost:5175 and pick an account. There is no database to install: it uses PostgreSQL inside the process, and saves its data in `api/.data`.

| Account | Role |
| --- | --- |
| `marco@northvale.example` | Crew lead, with a day to finish |
| `ana@northvale.example` | Crew lead of another project |
| `elena@northvale.example` | Coordinator |

The password for all of them is `demo-2026`. It is public on purpose. Each visitor gets a private copy of the sample data that lasts a day.

The signal switch works in this mode. To cut the real network and open the app without it, use the built version, because the development one has no service worker:

```bash
npm start           # http://localhost:3003
```

To use a PostgreSQL server, copy `.env.example` to `.env` and set `DATABASE_URL`.

## Tests

```bash
npm test            # rules, server, the phone's queue against the real server, and texts
npm run typecheck
npm run e2e         # full visits on desktop and phone, with accessibility checks
```

The tests cover a lost answer, a repeated change, a conflict settled each way, a sheet on hold and a session that ends in the field. In the browser they also cut the network, open the app without it and check that the hours arrive later.

Set `TEST_DATABASE_URL` to run the server tests on PostgreSQL. Each test file creates its own database there and removes it at the end. The browser tests need `npx playwright install chromium` once, or `PW_CHANNEL=chrome` to use an installed Chrome.

This version hasn't been deployed yet. It has run on Windows with the embedded database and with PostgreSQL 18, in desktop Edge and in its phone emulation. It hasn't been tried on a real phone.

## Sample data

Northvale Services, its people, projects and hours are invented. The time clock is simulated too: its hours come with the sample data.

## Design

The screens use Plano, a small design system I made for my portfolio demos. `web/src/plano` is a copy of it, so this repository runs on its own. The strips that show each person's day belong to this app.

## Stack

React 19, TypeScript, Vite, Tailwind CSS 4, Dexie, a service worker, Fastify, PostgreSQL, Drizzle, Zod, Vitest, Playwright.
