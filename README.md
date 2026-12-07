# Trattoria 57 Dashboard

Sales and business figures for Trattoria 57, read live from the till's database.

**Read only.** The dashboard never changes anything in the till or its database:

- `js/readonly-db.js` is the only code that talks to Supabase. It sends the sign-in, and after that it only makes plain reads (GET). Anything else is refused in code, and the page's security policy lets it talk to the restaurant's Supabase address only.
- The sales screens never download customer names or phone numbers. Training data (`train_*`) isn't read.
- The **Customers** screen pulls customers from the till **once every 3 days** (or when **Update now** is tapped), and keeps that copy on the device in between. Signing out deletes it from the device. It reads:
  - every booking's lead guest: name, phone, email, date, party size and status (came, coming, no-show, cancelled). Walk-ins are left out.
  - every takeaway order with a name or phone, from the website or taken on the till: what they had and the total
  - the till's guest profiles (one per phone number): eat-in spend, favourites, birthday and whether they agreed to offers. Allergies and staff notes are never downloaded.

  Bookings and orders with the **same phone number or the same email** count as one customer. For each customer it shows bookings, takeaways and total spent.
- **Copy offers list** copies only customers whose profile says they agreed to offers (`mkt: true`). `mkt: false` means they said no or asked to stop. No field means they haven't been asked, and they're left out.

## Signing in

Use a Supabase login of the restaurant's. The safest one is a **dashboard-only login** made with `supabase/dashboard-readonly.sql`. It can read figures and customers' contact details but can't save anything. It can't see allergies, booking notes, payment notes or staff PINs. If you ran it before, run it again so the Customers screen works. The instructions are at the top of that file.

## Files

- `index.html`, `style.css`, `js/app.js`: the screens
- `js/report.js`: the figures (a copy of the till's report maths)
- `js/readonly-db.js`: read-only access to the database
- `js/till-menu.js`: the till's menu sections, generated. After the till's menu code changes, run `node tools/sync-menu.mjs path/to/Trattoria-57/docs/index.html`
- `supabase/dashboard-readonly.sql`: the optional read-only login

## Later: two-way sync

Writes aren't built. If they're added, they go in a separate module with their own checks and a separate login, and `readonly-db.js` stays read-only.
