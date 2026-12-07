# Trattoria 57 Dashboard

Sales and business figures for Trattoria 57, read live from the till's database.

**Read only.** The dashboard never changes anything in the till or its database:

- `js/readonly-db.js` is the only code that talks to Supabase. It sends the sign-in, and after that it only makes plain reads (GET). Anything else is refused in code, and the page's security policy lets it talk to the restaurant's Supabase address only.
- Takeaway names and phone numbers on orders are never downloaded. Booking guest details are dropped as soon as they arrive (or never sent at all, with the read-only login below). Training data (`train_*`) isn't read.
- The **Customers** screen reads the till's guest profiles (one per phone number, built from paid bookings, website takeaways and 👤 Guest profiles): name, phone, email, birthday, visits, spend, favourite dishes and whether they agreed to offers. Allergies and staff notes are never downloaded. It only loads when that screen is opened, and at most every 5 minutes.
- **Copy offers list** copies only customers whose profile says they agreed to offers (`mkt: true`). `mkt: false` means they said no or asked to stop. No field means they haven't been asked, and they're left out.
- It reads only the days on screen, in pages of 1000 rows. Finished days are kept in memory so they aren't downloaded twice. With today on screen, it checks once a minute whether any order changed (a few bytes) and reloads only if one did.

The figures use the same maths as the till's End of Day Report (`buildReport` in the till's `docs/index.html`).

## Signing in

Use a Supabase login of the restaurant's. The safest one is a **dashboard-only login** made with `supabase/dashboard-readonly.sql`. It can read figures and the customer list but can't save anything. It can't see names or phone numbers on orders and bookings, allergies, or staff PINs. If you ran it before, run it again so the Customers screen works. The instructions are at the top of that file.

## Files

- `index.html`, `style.css`, `js/app.js`: the screens
- `js/report.js`: the figures (a copy of the till's report maths)
- `js/readonly-db.js`: read-only access to the database
- `js/till-menu.js`: the till's menu sections, generated. After the till's menu code changes, run `node tools/sync-menu.mjs path/to/Trattoria-57/docs/index.html`
- `supabase/dashboard-readonly.sql`: the optional read-only login

## Later: two-way sync

Writes aren't built. If they're added, they go in a separate module with their own checks and a separate login, and `readonly-db.js` stays read-only.
