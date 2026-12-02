# SpendTrack

Daily expense tracker (static web app, no build step) backed by Supabase.

## Setup
1. In the Supabase SQL editor, run `../../supabase/daily_expenses.sql` (creates only `daily_expenses`, with RLS).
2. `config.js` is committed with the project URL and the public anon key (safe to expose; RLS protects the data). To use another project, edit it or start from `config.example.js`.
3. Serve this folder with any static server, e.g. `python3 -m http.server 8080`, and open it on your phone or desktop.
   Sign-in only: create your user in Supabase (Authentication > Users > Add user) and turn off new sign-ups (Authentication > Sign In / Providers).

4. Run `../../supabase/daily_expenses_v2_sms.sql` once as well. It adds `ref_no` and `raw_sms`, so the same bank SMS can never be added twice. The app still works before this runs, but then it can only warn about "same amount, same day".

5. Run `../../supabase/kharcha_v5_money_types.sql` once. It adds `kind`, `method`, `account_last4` and `bank`, so spending can be split by credit card / debit card / UPI / cash / net banking. Both apps work without it, but payment methods and the cash wallet need it.

## Payment methods, income and cash (with the SpendTrack phone app)
- **How it was paid**: every detected payment is classified as credit card, debit card, UPI, net banking (NEFT/IMPS/NACH), wallet or ATM, with the card's last digits and bank. "By payment method" lists each card separately. You can also pick "Paid via" when adding or editing an entry.
- **Income**: bank credits (salary, UPI received, interest, cashback) are logged under Incomings automatically. Money from your own accounts is ignored, and money from the people under "Family who reimburse you" counts as "👵 Withdrawn from Mother". If you add income by hand that the phone already logged, SpendTrack asks before adding it twice.
- **Refunds** reduce the original expense, or remove it if the refund was full. A refund that can't be matched is logged as income.
- **Cash**: an ATM withdrawal goes into the cash wallet instead of spending. Until you log what it was spent on, it shows as "💵 Unaccounted cash", so month totals stay correct and cash is never counted twice.

## Phone automations (SpendTrack → Settings → Automations, each can be turned off)
Budget alerts at 80% and 100% · credit card due-date reminders from statement SMS · reminders before recurring bills · evening cash-spend nudge after an ATM withdrawal · family settle-up on the 1st with a WhatsApp message · Sunday weekly summary.

## Bank SMS parsing
**Parse Bank SMS** (or sharing an SMS to the app, or copying one before opening it) only adds money that actually left your account. These are rejected with a reason: failed or declined payments, refunds and reversals, cashback, money received, payment requests, bill / autopay reminders, credit card bill payments and transfers between your own accounts, OTPs, offers, and scam messages (KYC, "account blocked").

The preview shows the bank, account, reference number and a confidence label. You can fix the amount, description and date before adding. The date comes from the SMS, not the time you paste it. If you change a merchant's description, the next SMS from that merchant uses your version (saved on this device).

Run the tests with `node test-kharcha.js`. Add any SMS that gets misread to that file.

## Install on a phone
Open the page in Chrome (Android) and tap the menu > **Add to Home screen** / **Install app**. On iPhone use Safari > Share > **Add to Home Screen**.

## Signing in
1. Enter your email → SpendTrack emails a 6-digit code (existing accounts only; it never creates one).
2. Enter the code → you are signed in, and asked to **set a password** (or skip to keep the current one).
3. Later: sign in with the password, or tap "Forgot it? Email me a code".
For the code to arrive, the Supabase email template must include it: Authentication > Email Templates > **Magic Link**,
add `{{ .Token }}` (for example: `Your SpendTrack code is {{ .Token }}`). Supabase's built-in email sends only a
few emails per hour, which is plenty for one person.
The same login opens the Studio5 PO tracker (same Supabase project), so a new password applies there too.

## Fingerprint
- **In the phone app:** right after signing in it offers "Use your fingerprint to open SpendTrack?". When on, the
  app asks for your fingerprint (or phone screen lock) each time it opens and after a minute in the background.
  Turn it off in the app's Settings.
- **In a browser:** "Turn on fingerprint" uses the browser's own fingerprint / PIN (WebAuthn). This is a lock on the
  device only — the sign-in stays in the browser.

## Trip settle-up and Udhaar
- Trips tab: under the split balances, **Who pays whom** shows the fewest payments that settle the trip, and a **For what** view that lists, per pair, which expenses each amount comes from (offsetting what the other person owes back).
- **Udhaar** tab: notes money you lent to friends (or borrowed), with partial repayments, per-person totals and a WhatsApp reminder. It is stored in the shared settings row (`kharcha_loans`), so it syncs like trips do, with no SQL change.
- Logic lives in `ledger-logic.js` (tests: `node web/kharcha-book/test-ledger.js`).

## Wallet (Amazon Pay and other prepaid wallets)
The **Wallet** tab keeps a balance for a prepaid wallet. Type the balance once, then:
- **+ Top-up**: money moved into the wallet (for example from a card). It is a transfer, not spending.
- **Spent from wallet**: a purchase paid from the wallet. It counts as spending and lowers the balance. Log the full price; if part was paid by card, add that part as a top-up.
- **From an entry**: turns a card charge that was really a top-up (like "₹442 towards Amazon Pay") into a top-up so it is not counted twice.
- **Check balance**: compare with the wallet app and log any difference as spending or as a top-up (cashback, refund).
Entries are ordinary rows whose text starts with `👛` (purchase) or `👛➕` (top-up), so no database change is needed. Logic: `ledger-logic.js`.

## Look and feel (v47)
`modern.css` and `modern.js` add the bottom navigation bar (Home, Income, Add, Trips, More), the night-mode button (🌙/☀️, remembered on the device), the 7-day chart and chips on the top card, icon avatars on rows, and smart suggestions: type in the description field and past entries that match appear with their usual amount; tapping one fills the description and, if empty, the amount. They only use what `app.js` exposes (`window.__kharcha`) and the `kharcha:render` event, so they can be removed without touching the app logic.

## Where your money went (v48)
The old "Where it went, biggest first" list was merged into the category section, which is now a donut chart with a colour-keyed list. Tap a category to highlight it (the centre shows its amount and share) and set a budget; each row shows the change since last month.

## Monthly tab (v49)
**More > Monthly** reports one month at a time and lists every month below.
- **Saved this month** = Salary 1 + Salary 2 (and any other 💼 salary) minus personal spending. Investments count as saved and are shown as a chip. Family spending is not part of personal spending.
- **Family fund** = what Mother sent that month (👵 Mother's Pension and Mother Withdrawal entries in Income) minus family spending (🏠 entries, bills). It shows what is left, or how much family spending went **over**, plus your savings after covering the overflow.
- Add salaries and Mother's money each month in the **Income** tab; nothing needs to be set up here.
Logic: `getMonthlySummary` / `getMonthlyHistory` in `app.js` (tests in `test-kharcha.js`).

## Pay cycles and bank balance (v51)
- **Pay cycle** (Monthly tab, default): salary arrives on the last working day, so it pays for the *next* stretch of spending. A cycle runs from one "Salary 1" payday to the next; savings = every salary received in the cycle (Salary 2 too) minus personal spending, with the family fund working the same way. The open cycle shows "saved so far" and the next payday (last working day, holidays not known). Switch to **Calendar month** any time; the word that starts a cycle can be changed. Home screen totals stay calendar months.
- **Bank** (More > Bank): type the balance the bank shows; the estimate then adds the income you log and subtracts spending that really left the account. Not counted: credit-card spends (log the card bill as "Credit card bill"), cash and wallet spends, what friends or Mother paid. **Update balance** compares with the bank and can log the gap as spending. The estimate also shows on the home screen.
Logic: `payCycles`, `nextPayday`, `bankEstimate` in `ledger-logic.js`; `getPeriodSummary`, `isBankOut` in `app.js`.

### Cash income and the bank
If an income was paid in cash and kept at home, open More > Bank and tap **Kept as cash** next to it: it stays out of the bank estimate. When you deposit it, tap **Deposited ✓**. The deposit raises the bank balance but is a transfer, so income and savings are never counted twice. Do not log the deposit as a new income.

### Auto rules, bank accounts and income
More > Auto rules: names the app recognises (milk vendor, niece allowance, flat EMI), the day each is due, and which bank it comes from. On the due day a card on Home offers **Log it**. Every money-in and money-out belongs to one bank account: the rule's bank (HDFC for the EMI), else your Main account (ICICI). Income has a **Credited to** choice (a bank, cash at home, or not a bank). In the edit screen, **Income** moves a wrongly filed spend into Incomings.

### Moving money between your own accounts
More > Bank > **Move money between accounts** (needs two tracked accounts): pick From, To, amount and date. One balance goes down and the other up; it is never spending or income. A bank SMS that was logged as a spend can be converted from the edit screen with **Own transfer**. Undo is offered after each change.

### Own accounts, cards and transfer suggestions
More > Auto rules > My accounts and cards: last 4 digits of each bank account, your credit and debit cards, and your own UPI ids. A payment that mentions an account's last 4 is filed under that bank; credit-card spends stay out of the bank balance, debit-card spends come off the card's bank. When an entry names your own account, or an expense and an income of the same amount appear within 36 hours, Home suggests **Yes, own transfer / Swap / No**. Nothing is converted without a tap.

### Automatic own transfers
Payments to yourself are filed as own transfers without a tap. The signals: the payee is one of your own names (More > Auto rules > My accounts and cards), or it names your own account number or UPI id. The source bank comes from the SMS ("Acct XX602 debited" is ICICI); banks that print only the last 3 digits still match. An Undo toast follows each one. A credit from your own name that mirrors a transfer you already have is filed as the other half, not income.

### Own transfer from the phone notification, and no double counting
The phone's payment notification now has **↔ Own transfer** next to Personal and Family (tap the notification itself for every other destination). It files the payment with a 🔁 mark; SpendTrack then creates the balance move by itself (source bank from the SMS, destination the other tracked account). Corrections: a transfer is counted once (same entry, or the same amount between the same two accounts within 10 minutes, and twin SMS/notification copies of one payment hide together); a payment that already has a transfer record but lost its 🔁 mark when the phone re-synced it plain is marked again; a 🔁 entry with no record gets one.

### Balance from bank SMS
When a bank SMS prints the balance ("Avl Bal Rs 12,345.67"), the app sets that account's balance from it automatically (newest SMS wins, never older than a balance you typed later). Card SMS ("Avl Limit") are ignored. The Bank card says "Balance taken from your bank SMS". Banks whose SMS carry no balance (for example ICICI UPI debits) still need an occasional **Update balance**.

### Ash logo
The header logo turns to ash from left to right like a snap, drifts away, then pulls itself back together. It repeats for as long as the app is open (whole logo, ash, gone for a moment, back again) and a tap restarts it. It stays a still image when the phone asks for reduced motion. The home-screen app icon itself cannot animate.

### v68: home answer card, pace colour, hide amounts, search everywhere, tour
- **Safe to spend today** card under the total: bank balance minus bills still to come (from Auto rules), divided by the days to payday. Without a tracked bank it uses your monthly budget. It also says whether this week's pace is on track, close or over.
- The total card colour follows that pace: teal, amber, red.
- The eye on the total card blurs every amount (remembered on this device).
- The search box finds entries in every month: by name, an exact amount (`906`) or a range (`>1000`, `<100`).
- A three-step tour shows once; More > "Show the quick tour" replays it.

### v69: feel
- Opening splash: the rupee gathers itself out of ash (once per session; tap to skip; never longer than about 4 seconds).
- Money flies to the total when you add a spend (red) or an income (green with a coin burst).
- Soft sound and vibration on save, income and delete. More > Look and feel turns each off.
- Themes: Light, Midnight, Thanos (purple and gold). More > Look and feel.
- Screens fade in; cards and buttons press down; empty screens get a picture and a next step.
- Tool screens (Bank, Udhaar, Wallet, Auto rules, Monthly) no longer show the month card above them.

### v70: Insights (More > Insights)
- **Net worth**: banks + cash at home + wallets + what friends owe you − what you owe, with a 30-day line worked backwards from the bank movements (an estimate).
- **Your week**: four swipeable cards: the week against the one before, where it went, the biggest moment, and one tip.
- **Streak**: consecutive days under your daily limit (monthly budget / 30, or the safe-to-spend figure from your bank).
- **Savings goal**: a ring, "Add money", edit and remove with Undo (stored with your other settings).
- **Heatmap**: a calendar shaded by what you spent each day; tap a day to see it.

### v71: bills calendar, spend sources, month report, backup
- **Bills calendar** at the top of More > Auto rules: each rule with a day of the month shows on a month calendar (paid, coming up, not logged yet).
- **Where it left from** (Insights): this month or last month split by bank account, credit card, cash, wallet and what others paid.
- **Month report** (Insights): a picture of the month (spent, salary and saved, where it went, day by day) to share or save.
- **Your data** (Insights): download every entry and setting as one file; restore it later. Restoring skips entries you already have.

### v72: receipt photos
Open an entry, tap **Add photo**: the picture is shrunk to a small JPEG and kept in a private Supabase Storage bucket (`kharcha-receipts`, one folder per user, row-level security so only you can read it). Entries with a receipt show 📎; View, Replace and Remove (with a confirmation) are in the edit screen. Deleting an entry removes its photo after the Undo window; Undo keeps it. Backups save the receipt marks, not the photos.
SQL used (already applied to the project): `insert into storage.buckets ... 'kharcha-receipts'` plus four policies on `storage.objects` restricted to the user's own folder.

## v73 – Winged logo
The in-app header logo and splash now show a winged ₹ that flaps, lifts off through the top of the screen, vanishes, then drops back (tap to skip ahead). The home-screen / PWA icon is unchanged.

## v75 – Fire removed
Flames taken off the winged ₹ (back to the v73 look).

## v76 – No more repeated questions, no duplicates, credit card tab
**Phone (SpendTrack app, needs a fresh install from `main`):**
- A payment you already entered in SpendTrack (Family, Personal, a trip…) no longer asks "where should this go?". Matching is by amount and time (±36 h); it is checked when the SMS arrives, before every reminder, every ~30 min in the background and when the app opens, and the notification and its reminders disappear.
- Known payees are filed by themselves and the notification says where: "🤖 Auto-logged under 🏠 Family". They come from the Auto rules screen (shared with the web app): niece allowance, milk vendor (Family), LIC premium on the 22nd (Investment), small insurance premium on the 16th (Personal), flat EMI.
- A debit from one of your bank accounts and a credit into another a few minutes apart (even Rs 2, even with no shared reference) is one own transfer: one 🔁 entry, no questions.
- Once a day the phone reads every bank SMS since the 1st of the month and files anything it missed, through the same rules and duplicate check. Old messages never pop a prompt.

**SpendTrack (web):**
- Duplicate check runs every time entries load or refresh: the same payment twice (same SMS text, or a copy without the bank reference) is removed by itself with Undo; likely duplicates are only suggested ("Remove one" / "Keep both"). A row that carries a bank reference is never deleted.
- Own transfers between your two banks are found from the two bank SMS even when no name is mentioned; the credit side no longer becomes a second, reversed transfer.
- Auto rules: new built-in rules LIC premium (22nd, ₹5,000) and Insurance premium (16th, up to ₹2,000), added once to your list (delete one and it stays deleted). Rules can have an amount cap and "only near its day".
- 💳 **Credit card** screen (More > Credit card): what the card owes and what is available (exact from the card SMS "Avl Limit" once you type the limit; otherwise your starting figure + spends − bill payments), usage bar, and every card spend by day for this month / last month / all time.

## v77 – Nothing is silent any more
- **Why a credit can go unnoticed:** a message is only logged when the parser recognises its wording. Bank wording varies ("Acc XX602" instead of "Acct", "credited:Rs.", "NACH*COMPANY*DIVIDEND"), and the SMS-app notification path was stricter than the SMS path. A message that did not match was dropped without a word. Now: "Acc" wording, NACH/ACH/ECS dividends and interest are understood, and the income notification is audible and says which account got it ("💰 ₹161 credited to ICICI ··602").
- **Safety net:** any bank message with an amount and words like credited/debited/received that the parser still cannot read is kept, and you get "📩 ₹161 — I couldn't read this bank message" with **💰 It's income** / **💸 It's a spend**. Tapping one files it properly (a spend still asks where it goes). Messages from the last two days are announced; the daily catch-up since the 1st keeps older ones quietly.
- **Income tab** now also shows where this month's credits landed (all in your main bank; the other only by own transfers) and what they were (salary, family, dividend, interest, cashback, other).

## v78 – Gear always reachable
The phone-app ⚙️ button was being squeezed off the right edge of the header; the header is now tighter so title, logo, theme, version and ⚙️ all fit. Inside the phone app, More > Phone settings opens the same screen (SMS and notification access, Cloud Sync, lock).

## v79 – Phone connection
More > 📡 Phone connection: shows whether bank messages are really reaching SpendTrack (latest message, count for 24 h and the week), which email you are signed in with (the phone app must use the same one to sync), a button to open the phone app settings when you are inside the Android app, and a checklist (SMS permission, notification access, battery Unrestricted, Cloud Sync sign-in). Also in More: ⚙️ Phone settings (app only).

## v80 – Signed-out phone is no longer silent
Checked on the live database: the phone sent payments until the evening of 11 Oct and then stopped. The usual cause is the phone app being signed out of SpendTrack (its session is separate from the website's). The phone now posts a notification when that happens ("You are signed out… sign in again"), at most twice a day; payments wait on the phone and are sent after signing in. The money-types columns (kind, method, last 4, bank) were also missing from the live database and have been added.

## Trip friends' UPI IDs (v101)
Friends joining a trip link can enter their UPI ID (optional) or add it later with "Add my UPI". It is saved with them on the trip and prefills "Pay via UPI" for everyone. Additive only: existing data and settings are untouched.

## Smart search (v105)
The search box understands related words: "hair" finds salon/barber/parlour spends, "petrol" finds filling stations and pumps (HP, Indian Oil, Shell...), and likewise food, grocery, medicine, travel, recharge, bills, shopping and more. Small typos are tolerated, several words narrow the result, and amounts still work (906, >1000). It searches all months, newest first.

## Per-bank balances, forecast, unusual spends, ask (v106)
- Each bank (ICICI, PNB, ...) is added by itself from your bank SMS and its total moves to the newest balance the bank prints. No pop-ups. Only the ICICI balance is shown at the top of the app; all banks are under More > Banks.
- Credit card spends stay separate under the Credit card screen and never touch bank balances.
- Insights now has a month-end forecast and an "unusual spends" card (a payee far above its usual amount, or charged twice in a day).
- The search box answers questions: "food last month", "petrol this week", "how much did I spend today".

## Only your own banks (v107)
A bank SMS only updates the balance of that same bank. SMS from other banks (for example a family member's account) no longer touch your ICICI balance or count as bank money, and the top of the app shows ICICI only. Earlier wrong balances are repaired automatically.

## Calm home (v110)
The dashboard shows only the month total, the 7-day bars, today / 7 days / average, the safe-to-spend line, one "Add a spend" bar (the + button opens the full form, which folds away after saving), search, and the day-by-day list. Several due payments fold into one line, past months fold away, and the budget strip is hidden until a budget is set.

## Tappable top card (v111)
Tap any bar of the 7-day chart, or the Today / 7 days / Avg per day boxes, to see how much was spent and what it went on (categories and the biggest payments). The day you spent the most blazes with a flame; the other days are cool ice-blue, and today has an outline.

## Money back from the same person (v112)
When someone sends back money you paid them (you pay Rishabh ₹10,700, he returns ₹10,700), SpendTrack matches the two by the person's name from the bank SMS and counts neither as spending nor income (with Undo). It also matches when the return adds up to two or three recent payments to that person. A partial return asks first ("Rishabh sent ₹4,000 back?") and then lowers the original spend, noting "(↩ ₹4,000 back)". More > Udhaar shows "Sent and got back" for every person: sent, got back, and who is down; tap a person for the payments, and "It was income" undoes a match.

## Tap Today to jump to it (v113)
Tapping Today, or any bar of the week chart, scrolls down to that day in "Day by day", opens it and highlights it. When the day is not in the list (another month open, or a filter hides it) the summary popup opens instead. The popup now draws above everything inside the phone app too.

## Credit card on the home screen (v114)
"Where your money went" is gone from the home screen. In its place: this month's credit card spends (total and number of swipes). Tap it to see every card spend date-wise, with each day's total, and a link to the full card screen (what the card owes). Categories still show in the week and day popups on the top card.

## Calendar, pictures, sidebar, cash per bank (v115)
- Home has a month calendar: every date is a box coloured by how much was spent (the biggest day glows red/orange), with small pictures of what it went on (🍔 food, 📺 subscription, ⛽ fuel, 🛒 grocery, 🏧 cash...). Tap a date for that day's spends with pictures and times; "Edit these in the list" jumps to it. Below the calendar, the month's categories as picture chips (tap one to see every spend in it).
- Every spend in the list shows a picture and a coloured category label (Food, Subscription, Fuel, Grocery, Health, Travel, Salon, Shopping, Bills, Mobile & internet, Insurance, To a person...).
- Day by day shows the two newest days; "Show all days" brings the rest.
- ☰ menu at the top left opens a sidebar with every page.
- Bank page: each bank shows the cash withdrawn from it this month (and last month), with dates.
- Neater pages: consistent cards, spacing and headings on Bank, Trips, Udhaar, Card, Wallet and the rest; the trip picker no longer runs off the screen.

## Day card always on screen (v116)
Tapping a calendar date, a week bar or a top-card box opens a solid card near the top of what you are looking at (no longer pinned to the bottom edge, where the phone's navigation bar could hide it). Its amounts show even when "hide amounts" is on, since you opened it on purpose. Tap ✕ or outside to close.

## Clear calendar amounts, card dropdown (v117)
Calendar amounts sit in a solid pill (dark text on light, light on dark) so they read clearly on every colour, and stay visible in hide-amounts mode. The credit card box is a dropdown: tap it, pick the month (this month or any earlier month with card spends), and each date is its own dropdown showing that day's swipes with pictures, category and time; the newest date opens first. The repeated "By payment method" box is gone from Home.

## Trips home: banners, day-by-day flow, friends from contacts, one link per trip (v118)
- Trips opens on "Your trips": one colourful banner per trip (🏔️ Manali, 🏖️ Goa, 🏜️ Jaipur...) with dates, total and who is on it.
- Tap a banner: the trip's total and per-person share, then **People** (each with what they paid and what they owe or get back, and a "Send link" button), **To settle up**, and a **Day by day** timeline (Day 1, Day 2...) of every spend with a picture, who paid and the category.
- **Add from contacts**: pick a friend from your phone's contacts (inside the SpendTrack phone app after installing the new APK, or in Chrome on Android); or type a name. Spends split equally between everyone on the trip.
- **Share link / Copy link**: every trip has its own link. "Send link" next to a friend opens WhatsApp straight to that friend when their number came from contacts.
- The full trip tools (budget, categories, add spend, settle-up) are under "More trip tools".
- Home: the "Show all days" button is a solid button and never hides behind the bottom bar.

## Add from contacts fixed (v119)
Inside an older phone app, "Add from contacts" did nothing (the app's browser has a contacts feature that cannot open anything, and the error was silent). Now: in the latest phone app it opens your contacts; in an older app it explains and offers the update (installs over, keeps your data); in Chrome it opens Chrome's contact picker; if anything fails you see a message and can type the name. The phone app also always reports back to the page, even if the picker cannot open.

## Safer phone updates (v120)
- Per-person UPI IDs and trip links now back up to your SpendTrack account like your other settings, so a reinstall does not lose them.
- The app's signing key is refreshed daily in the build system (it used to be weekly, right at the 7-day point where GitHub drops it), and a build on main now stops instead of quietly making a new key, so an update always installs over the app you have.

## Fix mistakes on a trip (v121)
- **Remove someone**: the × next to each friend on the trip (asks first, says if they had paid for anything, and Undo puts them back). Their spends stay; the split is worked out again.
- **Delete a spend**: tap any spend in the trip's Day by day list (Undo restores it). A spend a friend added from the trip link is deleted for everyone.
- **Rename** the trip from the trip page.

## Install the app from the web page (v122)
On an Android phone in Chrome, SpendTrack shows a slim "📲 Get the Android app · Install" strip under the header (× hides it) and an "Install the app" entry in the ☰ sidebar. Both open a card with a one-tap Download button and the three install steps, including what to do if Google Play Protect blocks it. Hidden inside the app itself and on iPhone.

## Everything closes the way it opened, estimates per category, trip calendar (v123)
- **Tap again to close**: a trip closes by tapping its banner again, the Trips tab, or "All trips"; the + button closes the add form; More and the ☰ menu close on a second tap (☰ also has ×). Every card and sheet closes on ✕ or a tap outside.
- **Phone back button** closes the newest thing that is open (a card, the menu, More, the add form, an open trip), and from any other page goes back Home.
- **Where your money goes** (Home, under the calendar): every category with its own picture (Milk & dairy, Vegetables & fruits, Online shopping, Fuel, Food, Grocery, Subscription, Bills...), what it cost so far, the estimate by month end (dashed part of the bar), and how it compares with last month (red when it is over 20% up). Tap one to see each spend.
- **Trip calendar**: each trip shows its days as boxes (Day 1, Day 2...) coloured by spend, with pictures of what it went on (tap a day for its spends), and bars for Stay, Fuel, Food and the rest. Day numbers match in the calendar and Day by day.
- **Visual touches**: a light sheen across the top card and trip banners, calendar days pop in, the biggest day glows, bars grow in, cards glide up as you scroll. All of it turns off with your phone's "reduce motion" setting.

## Trip mode back, with a travel diary (v124)
- On each trip's page: **▶️ Start trip mode** / **⏸️ Pause** / **▶️ Resume** / **■ End trip**, with a plain line saying what happens. ON: every payment the phone sees is logged to the trip and split equally between everyone on it. PAUSED: payments go to Personal or Family as usual. ENDED: back to normal; the trip stays to view and settle. The trip list shows ● LIVE or ⏸ PAUSED on the banner.
- **Travel diary labels**: trip spends read like "Filled petrol in Gurgaon", "Breakfast in Gurgaon", "Lunch in Chandigarh", "Refilled petrol in Manali", "Stay in Manali". Meals follow the time (breakfast, lunch, evening snacks, dinner, late-night; cafés become "Coffee & snacks"); petrol after the first is "Refilled". The original merchant and time stay underneath.
- **📍 Where are you**: tap it on the trip page (also offered when trip mode starts) to set your town, from the phone's location when allowed or typed in. Spends after that are labelled with that town; a town in the merchant name ("Indian Oil MANALI") wins.
- Settle-up amounts are shown in whole rupees.

## Search tells you everything about a spend (v125)
Search "milk", "petrol", "swiggy" (or an amount) and you get a full panel, not just a list:
- **This month** in big numbers with the number of purchases, and ▲/▼ % against last month (at this month's pace).
- **Last month**, **monthly average** (last 5 months), **per purchase**, and **by month end** (estimate at this pace).
- **6-month bar chart**; tap a month to see only that month (tap again for all).
- **Habits in plain words**: how often you buy it and when ("about every day, mostly in the mornings"), where most often ("Milk vendor, 70 times"), the biggest purchase, and the all-time and yearly cost.
- **Every spend grouped by month**, each month with its own total; months fold open and shut.
- A specific word stays specific: "milk" means milk and dairy (Amul, paneer, curd, ghee...), not all groceries. × clears the search.

## Audit fixes: banks that aren't yours, trip security, layout (v126)

- **Not your bank, not counted.** SMS from a bank that isn't yours (PNB, a parent's account linked to your number) stay visible but never count as your income, spends or cash. The Bank page lists them under "Not your bank" with this month's in/out and a one-tap **Count as mine** (with undo). The setting is `kharcha_not_mine_banks` and syncs across devices.
- **Trip security.** `trip_add_owner_expense` now checks that you own the trip, and signed-out users can't call it. A paused trip link also stops friends adding spends, not just viewing. Amounts and descriptions have sane limits.
- **Faster database rules.** The row-level policies read `auth.uid()` once per query instead of once per row. Two foreign-key indexes were added.
- **Layout.** The Insights page no longer scrolls sideways on phones. A search for "milk" no longer says "incl. milk".

## Autopilot: safe to spend, bills, money coming in (v127)

- **🛡️ Safe to spend today.** A chip at the top of Home. Tap it to open **More → 🤖 Autopilot**.
  - Starts from your monthly budget if you set one. Otherwise it uses your usual month's income: the median of the last 3 months, or the last 30 days while history is short. This way a salary that lands on the 30th counts for the month it pays for.
  - Takes off what you've spent and invested, the bills still due and an optional monthly **keep aside**, then spreads the rest over the days left.
  - A day never gets more than 1.5× a normal day's share. Extra money shows as **spare**, with a nudge to save it.
  - Shows whether today is over its share and what each day gets from tomorrow.
- **📅 Bills on autopilot.**
  - Finds payments that repeat about once a month in 2 of the last 3 months: EMI, LIC, phone, subscriptions. Daily habits like milk are left out.
  - Shows the usual day, a countdown (in N days / tomorrow / due / N days late) and paid-this-month.
  - Flags price changes ("▲ ₹50 more than last month").
  - Bills you know can be added by hand, or with one tap from "Looks like a bill" suggestions. × means "not a bill", with undo.
  - Settings `kharcha_autopilot_bills`, `kharcha_autopilot_hide` and `kharcha_autopilot_keep` sync across devices.
- **💼 Money coming in:** salaries and pension with their usual day and whether they've arrived.
- **🔁 Fixed costs:** the monthly and yearly cost of your bills, their share of your income, and subscriptions priced per year.
- **📈 Last 30 days vs your usual:** categories creeping up or nicely down. Tap one to search it.
- **Trip settle-up:** each "to settle" row now has **⚡ Pay** and **📲 Ask**.
  - Pay opens your UPI app with their UPI ID and the amount. The UPI ID comes from the trip link, or you type it once.
  - Ask sends a WhatsApp with your UPI pay link.
  - **✓ Settled** records the settlement.
- **Fix:** the month-end forecast no longer treats daily milk as a monthly bill.

## Fixing Autopilot mistakes (v128)

- **Remove:** tap **×** on any bill. A bill you added, or tracked from a suggestion, is removed (with Undo). A bill Autopilot found is hidden. Paid bills are under **Show paid this month**.
- **Edit:** tap a bill you added (it shows ✏️) to change its name, amount or day.
- **Restore:** **🙈 Hidden bills · restore** lists everything you hid, with a **Restore** button, so nothing hidden is lost once the Undo pop-up is gone.
- **Keep aside:** tap **Change** and enter 0 to clear it.

## Ask before save & delete, delete for everything (v129)

- **Every save asks first.** Any form that adds, saves, logs, records, creates, sets or updates something shows **"Add this? / Save this?"** with what you typed (amount, description, date…). Nothing is saved until you tap **Yes**.
  - The same goes for buttons that save straight away ("Log it", "Save & Update Balance") and one-tap suggestions.
  - Forms that don't save a record (Sign in, Open UPI app, Send on WhatsApp) don't ask.
- **Every delete asks first.** Any delete, remove, × or "Not a bill" button shows **"Delete this?"** with what it is.
  - The spend editor's "tap again to delete" is now a proper confirmation.
  - Buttons that already ask their own fuller question ask only once.
- **Delete for everything you can create:**
  - **🗑️ Delete trip** on the trip screen. Its spends go too, the friends' link is switched off, and the confirmation shows how many spends and how much.
  - **🗑️ Delete** on Projects. Its entries go too.
  - **×** on each 📍 trip check-in, with Undo.
- **Switch:** ☰ → **🛡️ Ask before save & delete** turns the confirmations on or off (setting `kharcha_confirm_actions`, synced; on by default). Undo pop-ups still work either way.
- One central check (`safety.js`) covers every page and pop-up, including ones added later.
- **Fix:** opening Trips and then tapping **+** to add a spend could make the app step "back" out of itself after saving. The back-button history now waits for a pending back step before adding a new one, and never steps back past the app's first page.

## Every bank balance at a glance, with the family account (v130)

- **🏦 Bank balances** in the top card on Home and at the top of the Bank page: every account in one card.
  - Order: ⭐ ICICI (main) first, then your other accounts (HDFC), then family accounts.
  - Each row shows a colour badge, the balance, a bar sized to it, and a 30-day **balance trail** sparkline drawn from its SMS balances.
  - The small line says when it last updated: from an SMS, or when you last typed it. A typed balance older than 7 days says "tap to update", and tapping opens that account's Update balance.
  - The total shows only **your** accounts.
- **Family account.** A bank marked "not yours" (Papa's PNB, where Mom's pension comes in) now gets its own **👵 PNB · Mom's pension** card, created by itself from its latest SMS balance and updated with every PNB SMS.
  - Its money in and out is still never counted as your income or spends.
  - Stop tracking it with ×, and it won't come back (`kharcha_family_acct_off`).
- **Fix:** an SMS from a bank that has its own account here (HDFC) now goes to that account. It used to be filed under the main account (ICICI) and moved its estimate.
- HDFC updates itself as soon as an HDFC SMS with "Avl bal" reaches the phone app. Until then it uses the balance you type.

## Salary autopilot, refund matcher, bill reminders with the paying bank (v131)

- **💼 Salary day.** When a salary lands, a card on Home (and at the top of Autopilot) shows how it lasts until the same salary comes again:
  - the bills due before then (this month's still open and next month's early ones),
  - what you keep aside (or a 20% suggestion),
  - what is free to spend, about ₹X a day.
  - One tap saves the amount to your savings goal (it asks first), or sets a monthly keep-aside.
  - "Got it" or × hides it for that salary (`kharcha_salary_seen`, synced). Other incomes still to come (Salary 2) are listed as extra.
- **↩️ Refund matcher.** A credit that says refund, reversal, reversed, chargeback or cancelled is paired with the purchase it undoes: same shop word (AMAZON, MYNTRA…), before it, within 90 days.
  - Same shop and same amount: matched by itself. Neither is counted as spending or income, with Undo.
  - A partial refund, or a same-amount credit with no shop word: asked, and "Yes, a refund" makes the spend the net amount.
  - "Not a refund" leaves it as income. It uses the same store as paybacks, so Undo works the same way.
- **🔔 Bill reminders with the paying bank.**
  - Every Autopilot bill knows which bank pays it: your choice ("Paid from which bank?" when adding or editing), else the bank its payment came from, else the main account.
  - It shows "🏦 HDFC" on the bill and warns when that bank holds less than its bills due in the next 7 days ("⚠️ HDFC has ₹3,182. Add ₹2,536 before 5 Nov").
  - A **Coming up** card on Home lists bills due within 3 days, late, or short of money, using each bill's next due date (an EMI paid on the 5th shows next month's on the 30th).
  - The phone app gets every Autopilot bill (labels like "Flat emi · HDFC (low bal)") and reminds you 2 days before and on the day.
- **Fix:** long toasts no longer shrink into a circle.

## Card bills paid through Amazon Pay / CRED (v132)

- A bank debit that pays the credit card ("Amazon Pay Cred credited", CRED, "credit card repayment", BillDesk card…) shows a **"💳 your credit card bill?"** question on Home.
  - **Yes, card bill** files it as "🔁 Credit card bill · ICICI ··1014": not a spend (the swipes already were), still money out of the bank, and "Bill paid" on the Credit card page. Undo is there.
  - **No, a spend** leaves it as it is (`kharcha_cardbill_no`).
- Questions (card bill, refund, money back, duplicates, transfers) are never folded into the "N payments due this month" line.

## 🧺 Kitchen: what each grocery spend was, and how much you use (v133)

- **Known baskets fill themselves (✨).** At a kirana or milk shop: ₹36 / ₹72 = Amul cow milk ½ L / 1 L, ₹40 / ₹80 = A2 milk ½ L / 1 L, ₹136 = 10 coffee + Amul ½ L, ₹172 = 10 coffee + Amul 1 L. Not when the description names something else ("Banana ₹40").
- **Everything else asks "🧺 What did you buy?"** from a Home card ("Fill now", one spend after another, with Skip), or from the "🧺 + items" badge on any grocery row.
  - Tap item chips (your most used first), use ± for quantity, or type it: `adrak 40, sabzi 250g 30, 10 coffee, a2 1L` (Hindi names work too).
  - Names already in the description are pre-filled ("milk and paneer").
  - Whatever isn't filled is saved as "Other". Saving asks first.
  - A basket made only of priced packs teaches the app that amount for next time.
- **☰ → 🧺 Kitchen:** per month (this, last, two ago) groceries in total and how many spends are still to fill.
  - Per item: quantity used, money, price per unit, about how much a day, how often you buy it, change vs last month, and price changes.
  - **🛒 Likely to need soon** works this out from how often you buy each item.
  - **🏷️ Pack prices** can be edited (when Amul goes up) or added.
- Items are stored in a new `expense_items` table: one row per spend, only yours (RLS), and deleted with the spend. Catalogue and learned baskets are in `kharcha_item_catalog` / `kharcha_item_patterns`.
- Home cards (salary, bills, kitchen) now live inside Home's own section, so they never show on another page.

## Vendors remember what they sell (v134)

- **The shop decides, not the description.** The vendor is read from the bank SMS ("; LAVISH KIRANA S credited" → Lavish Kirana, "SANSKRITI S STO" → Sanskriti). Different shops stay different (Vijay ≠ Vijay Hardware).
- **Before learning anything,** the name gives a first guess:
  - salon / saloon / barber → always 💇 Haircut (filled by itself)
  - vegetable / fruit / Vijay → 🥬 vegetables & fruit first
  - kirana / store / Sanskriti / Lavish / Rajbir → milk, coffee, rice, atta, dal…
  - dairy / Shree Bala Ji / Shivam → milk & paneer
- **Every saved basket teaches its shop:**
  - which items it sells (shown first next time)
  - which basket each amount means **at that shop**: ₹100 at Lavish = 10 coffee fills itself next time
  - when the same amount has meant two things (coffee or rice), it asks with both as one-tap choices ("1× here"), until one is clearly the usual (75%+)
  - a shop that has only ever sold one thing (3+ times) fills it by itself
- **🏪 Your vendors** (Kitchen page): each shop with what it sells, what it learned from, and this month's spend. Tap to set "Sells" or "Always", × to forget what it learned (Undo). Stored in `kharcha_vendors`, synced.
- **🧺 What was it?** in any spend's edit form, so any shop can learn, not only grocery ones.
- A description that is only the shop's name is no longer read as an item.

## "What did you buy?" fits the phone (v135)

- The sheet has a fixed header and a fixed **Skip / Save items** bar; only the middle scrolls. It no longer squeezes everything into a short screen.
- It sizes itself to the space **above the phone keyboard**, and whatever you type into scrolls into view. The type box sits near the top, right under the items.
- 10 item chips, then **More ▾**. Item rows fit 320–360px phones. Inputs use 16px text, so phones don't zoom.
- No blurred backdrop, which rendered badly in the Android app.
- **Fix:** "Shree Bala Ji milk and paneer" pre-fills milk and paneer again. Only the shop's own words are ignored.

## 📷 Read an order screenshot (v136)

- In **What did you buy?**, tap **📷 Read order screenshot** and pick the order screen from Blinkit, Zepto, Instamart, BigBasket, Amazon and so on (up to 4 images for long orders).
  - The text is read **on your phone** with Tesseract (free, open source). The image never leaves the phone.
  - The reader (~6 MB) downloads once from the jsDelivr CDN and is cached after that.
- It fills every item with its price, size and count (500 ml x 2 → 1 L, 5 kg atta, 2 coffee packets), maps known items (milk, atta, pyaz, coffee…), and keeps new products under their own names.
- It skips the bill lines (MRP, discounts, handling, delivery) and uses the paid price, not the struck MRP.
- It shows the screenshot's **bill total** next to the payment ("✓ matches this payment"). Any difference (fees) is saved as "Other". Check the items, then Save.
- It handles the reader's usual slips (₹ read as £ / X / %, "1kg x 1" read as "lkgx1"). The parser is tested on real reader output.

## Order screenshots inside the Android app (v137)

- **App fix (new APK):** the file picker now unwraps the WebView's context to find the activity, as the contact picker does. Without that it could fail before the gallery even opened. It also reads images that gallery apps return in ClipData, which the old code ignored.
- **Web side, works with the current app too:** "Read order screenshot" picks one image at a time (tap again to add more), so galleries return it the normal way.
- If no image comes back, the sheet says so instead of doing nothing. Inside the app it offers **🌐 Open this in Chrome**, which opens the same spend's "What did you buy?" in Chrome (`#fill=<id>`), where picking always works.

## Order screenshots read right (v138)

Tested on a real dark-mode Blinkit "Repeat Order" list: 11 items, product photo beside each name, struck MRP beside each price. It now reads all 11 names and paid prices (₹1,399) exactly.

- **Dark mode:** white-on-black screens are flipped to dark-on-light before reading.
- **Product photos:** the bits the reader "saw" in the photos left of the names (low-confidence words left of the text column) are dropped, so they no longer end up in item names.
- **Each price read a second time, on its own:**
  - Only the strongest ink at the right of a row is kept, so the grey struck MRP disappears.
  - The ₹ sign, which the reader doesn't know (it came out as 2, 3, 7, #, T, ¥, £), is found by its shape: two bars on top and no flat base. Only the digits after it are read, as digits.
- **The name sits on the line above "1 ltr x 1 ₹249 ₹195":** it is taken from there, with the junk in front trimmed ("md Mangaldeep…" → "Mangaldeep…").
- **The payment settles what is still unclear:** if one price can't be read, it is worked out from the bill total (or this payment), and the note says which one. Unsure readings (743 = ₹743 or ₹43?) are picked so the items add up.
- The phone's status bar (clock, battery) and buttons like "Repeat Order" / "View cart" are ignored.
- "Cotton Phool Diya Batti" is no longer taken for flowers, and "Coriander Seeds" not for fresh dhaniya. Mustard oil still maps to Oil.
- Long product names get a full line above their − qty + ₹ controls, so similar items ("Whole Farm … Coriander Seeds" and "… Mustard Seeds") can be told apart.

## No more missing payments: sent before you answer (v139, new APK)

Why payments went missing: the phone sent a payment to SpendTrack only after you answered its "Personal / Family / Trip?" notification. An ignored or swiped notification meant a missing payment (₹9,283 insurance and ₹2,640 to Anju on 7 Nov).

- **Phone app (new APK):**
  - Every payment is now sent the moment it is read, as **"⏳ <payee>"** (not sorted yet).
  - Answering the notification updates that same row in place, using its SpendTrack id, so it never becomes two rows. Card payments have no UPI ref and are handled the same way.
  - Not sent early:
    - possible duplicate copies, until the duplicate question is answered;
    - old messages read again after a reinstall;
    - transfers and anything that isn't a spend.
  - If a payment sent early turns out not to count ("Not a payment", a transfer, a duplicate copy), its row is removed.
  - If you typed the payment in by hand already, the early row is removed and your entry is kept.
- **SpendTrack:**
  - An unsorted payment shows a **⏳ Not sorted yet** bar with one-tap **👤 Personal / 🏠 Family** buttons, plus the active trip if one is on.
  - Sorting it here is seen by the phone, which stops asking.

## Amazon Pay top-ups and the Pay Later bill are not spending (v140)

These two only move money:
- **Card top-ups:** a card charge that adds money to your Amazon Pay balance ("… on AMAZON PAY WALL") is now a 👛 top-up. What you buy from the balance is the spending.
- **The Pay Later bill:** the Amazon Pay Later auto-repayment ("towards AXIO via UPI AutoPay") is now **🔁 Amazon Pay Later bill**. The Zomato orders it pays for are logged on the days you placed them.

Before this, both were counted twice: once as the top-up or bill, once as the purchase.

SpendTrack recognises both by itself, including ones the phone sends as "⏳ to sort". The next Pay Later bill on 5 Dec will be filed the same way.

## Amazon Pay purchases logged in real time (v141, new APK)

A purchase paid from the Amazon Pay balance or with Amazon Pay Later (Blinkit, Zomato) sends no bank SMS, so the phone never saw it.

- **Phone app:** it now reads Amazon's "Your payment of ₹318 to Blinkit was successful" email from its Gmail notification, the moment it arrives.
  - The purchase is logged and asked about like any other payment.
  - Only these Amazon Pay emails are read from Gmail. Every other email is ignored unread.
  - A purchase is never merged with the card top-up of the same amount.
- **SpendTrack:** once sorted, a balance purchase is filed as a 👛 Amazon Pay spend, so the wallet balance stays right.
- **Needs:** Gmail notifications switched on for these emails. They land in the "Updates" tab.

## Smarter by itself, less to look at (v142)

- **Balance watchdog.** Bank SMS carry the balance after each payment. When the logged ins and outs between two of them don't add up, Home says so, e.g. "🔎 ₹177 left ICICI and isn't logged · between 5 Nov and 10 Nov", with **Log it** and **Ignore**. Banks marked "not mine" are skipped.
- **Files payees it has learned.** A payee you filed the same way at least twice (Vijay → Family) is filed by itself when the phone sends it as "⏳ not sorted", and the phone stops asking. Mixed answers or a single past answer: it keeps asking.
- **Real names for money in.** "💰 Received · Received" becomes what the bank's info line says: "Cash deposit (ATM)", "IMPS from mobile ··11111", or the sender's name.
- **Choose your pages** (More → 🧹 Choose pages).
  - Pages with nothing in them are tucked away from More and the side menu by themselves.
  - You switch any page off or on. Nothing is deleted; a page and its data come back with one tap.

## Your choice wins over keywords (v143)

- **Fix:** an entry you marked 👤 Personal was shown under Family when its name had a word like "bill" in it ("👤 credit card bill payment"). What you chose now always wins; the keyword guesses only apply to entries with no mark. A card bill is no longer taken for a household bill. Lavish Kirana stays Family, as before.
- A credit card bill paid through CRED is filed as a 🔁 bill payment (it pays for card spends already logged), and a bank's auto sweep into its own FD as 🔁, not as spending.

## Aurora look and a simpler Home (v144)

- **New look, "✨ Aurora":** dark background with slow drifting lights, glass cards, a light that travels round the month card, a glowing Add button, and rows that rise in. Inspired by the React Bits components, rebuilt in the app's own CSS (no library, no cost).
  - It is switched on once for everyone. Light, Midnight and Thanos are still under More → Look and feel, and the header button switches between Aurora and Light.
  - Motion is off when the phone asks for reduced motion.
- **Simpler Home (every look):** the month card, then **Needs you** (payments to sort, unlogged money, groceries to fill, reminders, with a count), then Add and your days. The calendar, category breakdown, card summary and month list sit behind one **📊 More about this month** button, which remembers whether you left it open.

## Every page checked in the new look (v145)

- **Income and Settle** no longer show the spending total and its chart on top; they keep only the month switcher.
- The app name fits beside the version button on small phones (it was cut to "Kharcha Boo").
- Home says "✨ All caught up" when nothing needs you.
- **Aurora:** the back bar is a floating pill; the big cards on Monthly, Kitchen and Autopilot are dark glass lit in their own colour instead of flat colour blocks (red when you're over, green otherwise); empty states and active pills glow.

## The calendar is back on Home (v146)

- The spend calendar is on Home again, between the reminders and your days. v144 had tucked it behind "More about this month"; that button now holds only the category breakdown, the card summary and the list of months.
- In Aurora the calendar days are lit by how much you spent: faint cyan for small days, violet for bigger ones, and a warm glow for the highest day. Today has a bright ring.

## Calmer, livelier dashboard (v149)

- The light line running round the dashboard edge, the sweep through the total, and the glare passing over the dashboard and banners are gone.
- Instead, soft aurora colours slowly drift behind the dashboard and the total gently glows (off if your phone asks for reduced motion).

## Incomes file themselves (v148)

- Infosys salary into ICICI → **💼 Salary 1 · Infosys**
- Cash deposited at an ICICI ATM → **💼 Salary 2 · Cash deposit**
- Money from mother's PNB account (UPI from Rattan Singh, or any name in "Family who reimburse you") → **👵 Withdrawn from Mother** (the month's home money)
- Dividends / interest (ACH credits: IRFC, TCS, IRCON…) → **💰 Dividend · … (ICICI)**
- Credits on mother's own PNB account are left alone; a label you typed yourself is never changed.

## Bills to pay: only what is really fixed or read from SMS (v147, new APK)

Before, three different guessers decided what was "due": payees that repeated in past months, built-in rules for the EMI, niece allowance and milk, and Autopilot's own list. They filled Home and the phone's reminders with bills that weren't bills.

Now there is one strict list, `billsToPay`:
- **Fixed premiums:** LIC on the 22nd and the insurance premium on the 16th. Nothing else has a date by default (the EMI, niece and milk rules still sort their payments, but are no longer "due on the Nth").
- **Bills read from bank SMS:** a card statement with its amount and due date. The phone app shares these with SpendTrack (new APK needed).
- **Nothing is guessed** from past spending.

How it behaves:
- A bill appears on Home 5 days before it is due (a card bill as soon as its SMS arrives) and stays until paid.
- It is ticked off by itself when a payment with its name arrives this month, or when the very same amount is paid close to the due date, whatever the payee is called.
- Home no longer shows the guessed "Coming up" reminders or the salary plan card. Both are still on the Autopilot page.
- The month forecast, safe-to-spend and the phone's bill reminders use this same list.

## Email code → set password → fingerprint (v150, new APK)
- Sign in with a 6-digit code from your email, then set a password (or keep the current one). Wrong or expired codes,
  mismatched or short passwords and rate limits get plain messages.
- In the phone app, right after signing in: "Use your fingerprint to open SpendTrack?" uses the phone's own
  fingerprint prompt. The app then locks when it opens and after a minute away, without reloading the page.
- The phone app's bridge to this page now trusts only `https://yadavs8.github.io/SpendTrack/web/kharcha-book/`
  exactly (it used to accept any address starting with `https://yadavs8.github.io`), and no other site can be framed in it.

## AutoPay radar and Tax savings (v154, new APK for the failed-payment alert)
- **More > AutoPay radar**: every payment the bank takes by itself (UPI AutoPay mandates, card standing
  instructions, NACH/ACH), read from the bank SMS. Monthly cost of bills and EMIs (investments shown apart),
  the next 10 days, and what needs a look: a **failed** debit, a price change, a ₹1 set-up check, one that stopped.
  A failed debit that was logged as spending can be taken out with **Not spent** (renamed "🔁 Failed · …", not deleted).
  One payee with several mandates (four SIPs on the 1st, 7th, 7th and 8th) is shown as separate mandates.
- **Phone**: an SMS saying an automatic payment failed ("could not be processed", bounced, insufficient balance)
  is no longer logged as spending, and raises its own "Automatic payment failed" notification.
- **More > Tax savings**: the tax year's (1 April – 31 March) payments that can lower income tax, with section
  numbers from the Income-tax Act, 2025 (in force from 1 April 2026) and the old numbers in brackets: life insurance,
  ELSS SIPs you tick, PPF/NSC/tuition (Section 123, old 80C, ₹1,50,000), health insurance (Section 126, old 80D),
  NPS, home-loan EMIs with the principal/interest split from the bank certificate. Asks old or new regime (these only
  count under the old one), warns in Jan–Mar about unused 80C, and exports a proof list (CSV) for the CA.
  A helper, not tax advice.

## Move spends out of a trip (v155)
Trip mode logs every payment the phone sees, so everyday spends (groceries, bills) can end up on a trip.
- **Tap a spend** in the trip's Day by day list: **👤 Move to Personal**, **🏠 Move to Family** or **🗑️ Delete spend**. A moved spend leaves the trip and the friends' shared link, the split is worked out again, and **Undo** puts it back on the trip.
- **☑️ Select** (next to Day by day) picks several spends at once (or **All**), then Personal, Family or Delete. Spends a friend added from the trip link can only be deleted, not moved, because they are not yours.

## Pop-ups fit the screen (v156, new APK for the navigation bar)
- Every pop-up stays inside the screen. A tall one (many fields, a long list, large phone text, a short or sideways screen) scrolls instead of running off the top and bottom, and its buttons are no longer squeezed.
- Pop-ups open on top of the More sheet, the side menu and the other sheets instead of partly behind them.
- The trip **Select** bar sticks below the phone app's ⚙️ button instead of under it.
- Phone app: the page now stops above Android's navigation bar (it used to run underneath it and hide the bottom of sheets and pop-ups). The strip behind the bar matches light or night mode.

## Taps that did nothing (v157)
- **Move to Personal / Save sometimes did nothing.** Two causes, both fixed:
  - The trip page was rebuilt on every background refresh (each load asked the server for the trip a dozen times, and every answer redrew the page), so a tap that landed mid-rebuild hit a button that had just been replaced. The page now redraws only when what it shows changed, and the trip and friends' spends are fetched once at a time.
  - Pull-down-to-close started at 2px of finger movement, so an ordinary tap that drifted slightly was taken as a pull and its click thrown away. A pull now has to move more than 12px.

## "Save this?" was hidden on some phones (v158)
On some Android phones, tapping **Save** in an entry's edit form (for example 👤 Personal → Save) seemed to do nothing. The "Save this?" box did open, but only its title showed, as a strip at the top of the screen, and its **Yes, save** button was cut off. v156 had sized pop-up backgrounds with `100dvh`, which some Android WebViews compute far too small. Pop-up backgrounds are now pinned to the four screen edges and never clip their box.

## Pop-ups always in front (v159)
On some Android phones a pop-up ("Save this?", the trip spend choices) was drawn behind the page, so Save or Move to Personal could not be reached. `toplayer.js` now moves every pop-up that is on screen into a native `<dialog>` opened with `showModal()`, the browser's top layer, which nothing on the page can cover whatever its CSS. Pop-ups keep their own look and buttons; Escape or the back gesture closes the newest one. Browsers without `<dialog>` are unaffected.

## Amazon Pay orders no longer slip through (v160, new APK for the notification)
A card payment "on AMAZON PAY WALL" only loads the Amazon Pay balance, so it is not spending; the Blinkit / Amazon
order it paid for is, and Amazon's own message about it (an email) usually never reached the phone. Now:
- **Phone:** 10 minutes after such a top-up, if no Amazon Pay purchase was logged, a notification asks
  "₹2,089.90 went into Amazon Pay. What did you buy?" with **Blinkit / Amazon / Other**.
- **Form:** shop and the **full order amount** (part may come from the balance: the 18 Nov Blinkit order was ₹2,294,
  the card paid ₹2,089.90). Logs "👛 Amazon Pay · <shop>", which counts as spending; the top-up still does not.
- **Home** shows a card for top-ups of the last 3 days still waiting; the **Wallet** page lists all of the last 30
  days, with "Kept in wallet" for money that stays in the balance.
## Trip fixes, done the safe way (v162, new APK for trip mode)
- **Back to the pop-ups that worked (v155).** The pop-up changes of v156–v159 are undone: on some Android phones they cut the "Save this?" box down to its title or drew it behind the page.
- **Fix a trip spend right in the list.** Tap a spend in the trip's Day by day list: 👤 Personal, 🏠 Family, 🗑️ Delete and Cancel open just under it. No pop-up; a move happens at once and **Undo** puts it back. **☑️ Select** → Personal / Family / Delete also works at once with Undo (only a friend's spend from the trip link still asks before deleting).
- **Trip mode stops filing things that are not trip spends** (phone app, new APK): a credit card bill (CRED, "credit card bill"), a payment of ₹25,000 or more (a fixed deposit, rent, a transfer), subscriptions and bills (Claude, Netflix, recharges, insurance, EMI...), and payees you have filed as Personal / Family twice or more are asked about ("Personal / Family / Trip?") instead of going to the trip by themselves. Everything else still goes to the trip.
- **Friends' trip link shows the right spends.** Copying your spends to the shared ledger could run twice at once and add duplicates, and a spend you changed or moved off the trip stayed there. Now one copy runs at a time, and each run removes your own duplicate or out-of-date rows (never a friend's spend or a settle-up).
- **Friends' spends appear while you look.** A spend a friend adds from the trip link now shows in your app within about 20 seconds while the Trips page is open (and as soon as you come back to the app), the same way the link page already updates. Before, the app only picked them up after it was reopened.

## "Who are you?" on the trip link (v163)
- Friends opening the trip link no longer type their name: they see **Who are you?** with a button for each person on the trip (the people who have joined, plus the friends you added in the app) and tap theirs. They are in straight away, with their own spends and balance, even on a new phone.
- **Someone else? Type your name** is still there for anyone not on the list; typing a listed name also gets them in.
- Needs `../../supabase/kharcha_trip_v3_pick_your_name.sql` (adds `trip_member_names` and `trip_join_as`; `trip_join` is unchanged). Anyone with the link can pick any listed name, like a shared Splitwise group: the link is the group's secret.

## Edit a trip spend (v164)
- **On the trip link** each friend sees **✏️ Edit** and **🗑️ Delete** on the spends *they* added (not on anyone else's). Edit changes the amount, what it was for, the date, the category and who it is split between; Delete asks "Delete this spend? Yes / No" right in the list.
- **In the app**, tapping a spend on a trip now offers **✏️ Edit** next to Personal / Family / Delete. Your own spend is changed with Undo and the friends' copy follows; a friend's spend is changed for everyone.
- Needs `../../supabase/kharcha_trip_v4_edit_spends.sql`: `trip_update_my_expense` / `trip_delete_my_expense` only touch a spend added with the caller's own trip-link membership (and never a settle-up), and a policy lets the trip owner update spends on their own trips.
- **v165:** tapping a friend's spend in the trip's **More trip tools** list opened only "Delete this trip expense?". It now opens **✏️ <name>'s spend** with the amount and what it was for to change (for everyone), plus 🗑️ Delete and Cancel.

## People-first trip page (v166)
- **💸 Who pays whom** is the first thing on the trip, in the app and on the friends' link: every payment that settles the trip, with Pay / Ask / Settled.
- **👥 People**: one tile per person (paid, gets back / owes). Tap a person to see where they spent (and who each spend was shared with, and how much each), their share of everyone else's spends, what is **only for them** (e.g. Rahul's flight EMI and old Kerala dues, shown separately), whom they pay and what is already settled.
- Calmer page: the trip calendar (app) and All expenses / Spending by category / Why you owe (link) fold away until tapped; the old "Balances & shares" list is replaced by the People tiles; "Get the trip app" moves to the bottom. The banner shows your real share instead of total ÷ people.
- **Fix:** the trip link worked out the group from the friend list baked into the link and the browser, so an old link that still named a removed friend split shared spends 6 ways. It now uses the trip's members from the server plus the organiser, the same group as the app.
- Logic: `tripPersonView` in `ledger-logic.js` (same rules as `tripSettlement`; tests in `test-ledger.js`).

## Pay each person directly (v167)
**💸 Who pays whom** (app and trip link) has a switch: **Fewest payments** (default: the fewest transfers that settle everyone) or **Pay each person directly** (everyone pays each person they owe, after netting what the two owe each other; each row lists what it is for). What each person pays or gets in total is the same either way. The choice is remembered on the device; the People breakdown and "You owe / you get back" follow it. Logic: `tripSettlement(...).pairs`, `tripPersonView(..., { direct: true })`.

## What everyone spent, on top (v168)
- The trip now opens (app and trip link) with **🧾 What everyone spent**: one block per person (most paid first) with what they paid, their share, gets back / owes, and their spends, each saying who it was split among and how much each ("split among Vinay, Bijoy, Rahul · ₹1,066.67 each", "only for Bijoy"). The first three show; "Show all" opens the rest.
- **💸 Who pays whom** follows, now **Pay each person directly** by default (so e.g. "Vinay → you ₹9,388.20" shows even though Vinay is owed money overall); **Fewest payments** is one tap away.
- Long spend names wrap instead of pushing amounts off the screen.
- **v169:** **💸 Who pays whom** is the first card again (above What everyone spent) and is grouped by payer: "Rahul pays ₹46,498.74 in total", then each person he pays and how much (with what it is for), biggest payer first; anyone who pays nobody says so ("Vinay pays nobody · gets back …").
- **v170:** **✓ Settled** works again: it crashed on save (it called two functions that no longer existed), so nothing was recorded. It now records the payment, full or part, in the shared trip ledger only (new `trip_owner_add_settlement`, `supabase/kharcha_trip_v5_record_settlement.sql`), never as a spend. The friend who paid is the row's member, so the trip link and the app both lower what they still owe. The box uses the app's styled pop-up, saves without a second "Save this?", shows an error if it fails, and the toast has Undo.
- **v171:** PNB balance SMS that say "Aval Bal 1395264.66 CR" (not "Avl Bal") now update the balance too; before, only PNB messages with "Avl Bal" did.
