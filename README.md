# Trattoria 57 Dashboard

Sales and business figures for Trattoria 57, read live from the till's database.

**Read only.** The dashboard never changes anything in the till or its database:

- `js/readonly-db.js` is the only code that talks to Supabase. It sends the sign-in, and after that it only makes plain reads (GET). Anything else is refused in code, and the page's security policy lets it talk to the restaurant's Supabase address only.
- Takeaway customer names and phone numbers are never downloaded. Booking guest details are dropped as soon as they arrive (or never sent at all, with the read-only login below). The guests list and training data (`train_*`) aren't read.
- It reads only the days on screen, in pages of 1000 rows. Finished days are kept in memory so they aren't downloaded twice. With today on screen, it checks once a minute whether any order changed (a few bytes) and reloads only if one did.

The figures use the same maths as the till's End of Day Report (`buildReport` in the till's `docs/index.html`).

## All time

The All time screen ranks every menu item from most to least ordered since the till's first order, with 0 for items never ordered. Each finished day is counted once, and its dish totals (counts only, no customer details) are saved in the browser on that device. Past days are never downloaded again, and they stay counted on that device even if old orders are later cleared from the till. A new device counts everything once on first open.

## Signing in

Use a Supabase login of the restaurant's. The safest one is a **dashboard-only login** made with `supabase/dashboard-readonly.sql`. It can read figures but can't save anything, and it can't see customer names, phone numbers or staff PINs. The instructions are at the top of that file.

## Files

- `index.html`, `style.css`, `js/app.js`: the screens
- **Devices** screen: green / red lights for the kitchen, bar and till printers, the till computer and the tablets. It reads the same check-ins as the till's printer lights (`printers`, `hub/main`, and `devices` once tablets check in), every 30 seconds while it's open and every 5 minutes otherwise. With the dashboard-only login, run the updated `supabase/dashboard-readonly.sql` once so it can read them.
- `js/report.js`: the figures (a copy of the till's report maths)
- `js/readonly-db.js`: read-only access to the database
- `js/till-menu.js`: the till's menu sections, generated. After the till's menu code changes, run `node tools/sync-menu.mjs path/to/Trattoria-57/docs/index.html`
- `supabase/dashboard-readonly.sql`: the optional read-only login

## Later: two-way sync

Writes aren't built. If they're added, they go in a separate module with their own checks and a separate login, and `readonly-db.js` stays read-only.
