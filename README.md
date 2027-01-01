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

## Insights

The Insights screen (and the short version at the top of today's Overview) points out what the figures mean: today's pace and likely finish, the next 7 days, dishes selling more or less than usual, a prep list, busy hours, and things to look into such as bills left open, missing clock-outs, rising discounts or voids, a slower kitchen and no-shows.

- "Usual" is the median of the same weekday over the last 8 weeks. Closed days and special days are left out, and at least 3 such days are needed.
- "Last 7 days" is compared with up to 4 weeks before it. A dish is only listed when the change is bigger than normal ups and downs.
- It's all worked out in the browser (`js/insights.js`). No figures are sent anywhere.
- Each finished day is downloaded once, and only its totals are kept on the device (no customer names, phone numbers or table names). Signing out deletes them.
- Special days and bank holidays are for England and Wales.

## All time

The All time screen ranks every menu item from most to least ordered since the till's first order, with 0 for items never ordered. Each finished day is counted once, and its dish totals (counts only, no customer details) are saved in the browser on that device. Past days are never downloaded again, and they stay counted on that device even if old orders are later cleared from the till. A new device counts everything once on first open.

## Signing in

Use a Supabase login of the restaurant's. The safest one is a **dashboard-only login** made with `supabase/dashboard-readonly.sql`. It can read figures and customers' contact details but can't save anything. It can't see allergies, booking notes, payment notes or staff PINs. If you ran it before, run it again so the Customers screen works. The instructions are at the top of that file.

## Files

- `index.html`, `style.css`, `js/app.js`: the screens
- **Devices** screen: green / red lights for the kitchen, bar and till printers, the till computer and the tablets. It reads the same check-ins as the till's printer lights (`printers`, `hub/main`, and `devices` once tablets check in), every 30 seconds while it's open and every 5 minutes otherwise. With the dashboard-only login, run the updated `supabase/dashboard-readonly.sql` once so it can read them.
- `js/report.js`: the figures (a copy of the till's report maths)
- `js/insights.js`: what's usual, forecasts and pointers
- `js/readonly-db.js`: read-only access to the database
- `js/till-menu.js`: the till's menu sections, generated. After the till's menu code changes, run `node tools/sync-menu.mjs path/to/Trattoria-57/docs/index.html`
- `supabase/dashboard-readonly.sql`: the optional read-only login

## Later: two-way sync

Writes aren't built. If they're added, they go in a separate module with their own checks and a separate login, and `readonly-db.js` stays read-only.
