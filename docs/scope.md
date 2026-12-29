# Field timesheets that work offline: scope

Portfolio demo 3 of 5 · December 29, 2026 · Status: approved December 29, 2026

## Purpose

Show, in a two-minute visit, that Juan David can build an app that keeps working without a signal and never loses or duplicates what people typed. Demo 1 covers full stack and AI, and demo 2 covers data. This one covers offline work, sync and conflicts.

## What a visitor does

1. Opens the link and picks an account: the crew lead in the field or the coordinator in the office.
2. As the crew lead, turns the signal off, enters hours for the crew and sends the day's sheet. Everything is saved on the device and waits in a visible queue, even after a reload.
3. Turns the signal back on and watches the queue empty. One entry stops, because the office corrected the same hours in the meantime.
4. Compares both versions side by side, picks one, and the sheet goes out. The coordinator then approves it and sees the history of every change.

## What gets built

- **Six screens:** sign-in, the crew lead's sheets, one day's sheet, the sync queue with its conflicts, the coordinator's approvals, and the history of a sheet. The crew lead's screens are designed for a phone first, with large targets. All of them work on phone and desktop, in English and Spanish, light and dark.
- **An app that opens without a connection:** it is installable, and the crew's data lives in the browser's database.
- **A signal switch in a demo bar:** it cuts the app's own connection, so nobody has to use airplane mode. Real airplane mode works too.
- **A way to cause the conflict:** the demo bar has a button that corrects one of the entries as the office. It makes a real change on the server and is labeled as part of the demo.
- **Sync in both directions:** changes go up one by one with their own ID, and what changed on the server comes down. Each change ends as saved, already saved, in conflict or rejected with a reason.
- **One rule that matters:** a person's hours by activity must add up to the hours on the time clock before the sheet can be sent. The device checks it, and the server checks it again.
- **Three statuses:** open, sent and approved. The coordinator can also return a sheet with a note, which opens it again.
- **Sign-in and private sandbox:** the same approach as demo 1, with three invented accounts.

## Stack

React 19, Vite, TypeScript and Tailwind 4 · Dexie over IndexedDB and a service worker · Fastify · PostgreSQL with Drizzle · Zod schemas and rules shared by both sides · Vitest and Playwright. Hosted on Vercel and Neon. On a laptop it runs with an embedded database, so `npm install` and `npm run dev` are enough.

## Left out

Native Android and iOS apps, a real time clock connection, payroll and overtime rules, crew and activity management, notifications, reports and exports.

## Decisions

- **A person settles a conflict, not the clock.** Every entry has a version number. If the server's version moved since the device last saw it, the change stops and asks. "The last one wins" is less work, but it erases someone's correction without telling anyone.
- **Only the same entry can conflict.** An entry is one person, one day and one activity. Two people working on the hours of different crew members never block each other. While building it, one thing changed: the rest of that person's day now waits with the entry, so the choice is between two whole days that add up.
- **Repeating is safe.** The server remembers the ID of each change, so a retry after a dropped connection can't count the hours twice.
- **Sending waits its turn.** A sheet sent without a signal goes up after its entries, and stays on hold while one of them is in conflict.
- **Nothing is thrown away quietly.** If the session ends while offline, the queue stays and the app asks to sign in again. Signing out with unsent changes gives a warning first.
- **A web app instead of a store app.** A visitor can try it from a link. The cost is that the browser can clear its storage, so the app asks it to keep the data and always shows what hasn't been sent.
- **Conflicts are yellow, never red.** This demo's color is rust, which sits close to the error red, and a conflict is a question, not an error. The two tones get more distance in Plano first.
- **Everything is fictional:** Northvale Services, its crew, projects and hours.
- **Language:** the app speaks English and Spanish. The code and the README are in English.

## Done when

- A new visitor can complete the four steps above on the live site, on a phone and on a computer.
- Tests cover a repeated change, a connection lost halfway, a conflict settled each way, a sheet on hold, a session that ends while offline, sandbox separation, and one full run in the browser with the network really cut.
- The README covers the problem, screenshots, the architecture, the main decisions and tradeoffs, and how to run it.
- A scan of the files and the Git history finds no company names, real data or secrets.
- Juan David has reviewed it and approved publishing.
- The GitHub profile shows it: its sheet turns to color on the cover and it joins the projects.

## Size and order

About 3,500 lines including tests, in four steps: rules, data and sync on the server; the local database and the queue; the screens; then review and publishing. Sign-in, the sandbox and the embedded database start from demo 1's code, which is already tested.
