# یار — Personal productivity, in Persian

A single-user, self-hosted productivity app: **tasks, a daily log and notes**, with a Jalali
(Shamsi) calendar, a fully Persian RTL interface and a SQLite database on your own disk.

No account. No sync. No notifications. It runs from one command and can be opened from your phone
on the local network.

The design premise: the app will never remind you, so the only thing that builds the logging habit
is friction that is close to zero — one line of text and Enter, from anywhere.

---

## Run it

```bash
npm install
npm run build && npm start     # → http://127.0.0.1:8787
```

Development, with hot reload for all three packages:

```bash
npm run dev                    # API on :8787, Vite on :5173 (proxies /api)
```

Other commands:

```bash
npm test                       # vitest: shared units, server API/DB, client components
npm run typecheck              # tsc across all workspaces
```

### Configuration

All optional, read from the environment at startup:

| Variable       | Default              | Meaning                                             |
| -------------- | -------------------- | --------------------------------------------------- |
| `HOST`         | `127.0.0.1`          | Bind address. `0.0.0.0` exposes it on your network.  |
| `PORT`         | `8787`               | Port for the API and the built client.              |
| `DB_PATH`      | `./data/app.db`      | SQLite file (created, with WAL sidecars, on demand). |
| `CLIENT_DIST`  | auto                 | Built client folder, if you move it.                |
| `LOG_LEVEL`    | `warn`               | Fastify logger level.                               |

### Opening it from a phone

```bash
HOST=0.0.0.0 npm start         # then http://<your-lan-ip>:8787 on the phone
```

**There is no authentication.** Anyone who can reach that address can read and write everything.
Keep it on `127.0.0.1` unless the network is yours, and prefer a VPN over an open port. The server
does not send CORS headers and rejects requests whose `Origin` does not match its `Host`, which
stops a random website from using your browser as a proxy — but that is a guardrail, not a login.

---

## Your data

Everything lives in one SQLite file. Three ways out, all from **تنظیمات ← داده‌ها**:

- **Export JSON** — the entire dataset, including settings and the applied schema versions.
- **Export CSV** — tasks and the daily log, with a UTF-8 BOM so Excel opens Persian correctly.
- **Backup database** — a consistent copy taken with SQLite's online `backup()` API, so it is safe
  to run while the app is writing. The filename is Jalali, e.g. `yar-backup-1405-09-10-1024.db`.

Restoring:

```bash
# either replace the file while the app is stopped
cp ~/Downloads/yar-backup-1405-09-10-1024.db data/app.db && rm -f data/app.db-wal data/app.db-shm

# or import a JSON export in Settings (replaces everything, after asking twice)
```

To start over: stop the app and delete the `data/` folder.

---

## How it is put together

```
shared/    types, zod schemas, and the calendar engine — used by both sides
server/    Fastify + better-sqlite3, one folder per module
client/    React + Vite + Tailwind v4 + TanStack Query + React Router
data/      the SQLite file (gitignored)
```

### The module registry

Both halves of the app are assembled from a list. A feature module on the server is:

```ts
// server/src/modules/<name>/index.ts
export const myModule: ServerModule = {
  id: 'my-module',
  migrationsDir: fileURLToPath(new URL('./migrations', import.meta.url)), // optional
  setup: (ctx) => ctx.tags.registerUsage({ kind: 'task', table: 'my_tags', entityColumn: 'my_id' }),
  routes: (app, ctx) => { /* register handlers */ },
};
```

…then appended to `server/src/modules/index.ts`. On the client a module exports
`{ id, nav, routes }` and is appended to `client/src/modules/registry.tsx`. That is the whole
contract: nav items, routes, migrations and tag tables all register themselves, and no module
needs to know the others exist.

Current modules: `core` (settings, tags, cross-links), `tasks`, `log`, `notes`, `review`, `data`.

### Modules do not import each other

- **Cross-module writes go through the event bus.** Checking off a task emits `task.completed`; the
  log module subscribes and files a timeline block. Tasks has no idea whether logging exists.
- **Cross-module reads go through core.** Tags and links are core primitives: `links` is a
  polymorphic `task ↔ log ↔ note` table, so any module can reference any other without a foreign key
  to its table. A feature module declares its own tag join table at setup, which is how core counts
  tag usage without naming a single feature table.
- **`review` is the one reader that looks across tables**, and it is read-only by construction — it
  owns no migrations and issues no writes.

### Time

- Every timestamp is **UTC epoch milliseconds**. No Jalali string is ever stored.
- Day boundaries are computed in **Asia/Tehran** by `shared/src/jalali` and passed to queries as
  epoch ranges, so "today" means the same thing on the phone and on the server.
- Formatting lives in one hook (`useFormatter`), which applies the Persian-digit setting, the
  24-hour clock and Persian month names. Persian digits are the default; **تنظیمات** can switch to
  Latin, and the `<html dir="rtl">` shell keeps mixed-direction text from jumping around.
- The week starts on Saturday. The date picker is Jalali — the native Gregorian input is never used.

### Search

Notes and tasks are indexed with SQLite **FTS5**. Persian text is folded before it is indexed
(`ي`→`ی`, `ك`→`ک`, `ة`→`ه`, harakat removed, ZWNJ treated as a space), so searching with either
alphabet finds either spelling. If the index returns nothing, the query falls back to a normalised
substring scan, and titles are weighted above bodies.

---

## What each section does

- **امروز** — today's date, the quick-add input, today's tasks, today's timeline.
- **تسک‌ها** — views (today / week / overdue / inbox / done / all) in list, kanban or Jalali
  calendar layout; projects, tags, subtasks, priorities, estimates, recurrence
  (daily / weekly with chosen weekdays / monthly with end-of-month clamping / custom intervals).
  Overdue tasks get inline actions: move to today, tomorrow, or drop the date.
- **گزارش روز** — three entry speeds: type a line and Enter (starts now, or right after the last
  block), “I just finished, it took N minutes”, or the full form for past times. Blocks can stay
  ongoing and be closed with one tap. The day timeline shows untimed gaps you can tap to fill,
  warns — but never blocks — on overlaps, autocompletes repeated activities, and ends the day with
  a work/personal split.
- **یادداشت‌ها** — TipTap rich text with RTL support and debounced autosave, folders (nested),
  tags, pinning, an uncategorised view, full-text search, and links to tasks and log entries.
- **مرور** — weekly totals, a stacked time chart per Jalali day, what was finished and what is left.
- **تنظیمات** — theme, digit style, defaults, habit options, and all data tools.

### Deliberately not here

Reminders, notifications, Pomodoro or any timer, focus modes, per-space rules, AI, offline/service
worker, sync, and accounts. They were out of scope, so they are not hiding in a feature flag.

---

## Tests

```bash
npm test
```

203 tests, in three projects:

- **shared** — Jalali conversion against known anchors, Tehran day ranges, 24-hour and digit
  formatting, month grids, recurrence (including month-end clamping), overlap and duration
  arithmetic, gap detection, the quick-add parser, and every zod schema.
- **server** — migration runner (ordering, idempotency, rollback) and API tests per module against
  an in-memory database: task views, recurrence side effects, the three log entry modes, auto-log
  on completion and its undo, FTS search with folded variants, folder cycles, export round-trip
  through a second server, CSV escaping and a backup file verified as real SQLite.
- **client** — the shell: registered navigation, RTL chrome, Jalali header, space switcher, theme,
  and the settings screen.

To screenshot the running app with headless Chrome (used for verifying each milestone):

```bash
node scripts/shot.mjs --url http://127.0.0.1:8787/ --out /tmp/shot.png [--dark] [--mobile]
```

---

## Adding a section

1. `mkdir server/src/modules/habits`, add `migrations/0001_init.sql`, a repository, and an
   `index.ts` exporting a `ServerModule`; append it to the server registry.
2. `mkdir client/src/modules/habits`, export `{ id, nav, routes }`, append it to the client registry.
3. Need to react to something another module did? Subscribe to a bus event in `setup`.
   Need to be referenceable from elsewhere? Add your kind to `LINK_KINDS` in shared and call
   `ctx.links` — no schema change required.

Nothing else has to be edited.
