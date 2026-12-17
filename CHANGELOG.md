# Changelog

All notable changes to Oboo are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [SemVer](https://semver.org).

## [Unreleased]

### Added

- **Submission files:** the README shows screenshots of every main app (a made-up clothing maker) and a tech stack table. A `README.txt` explains how to run Oboo in two commands, and the project is licensed under MIT (`LICENSE`).
- **Public homepage:** visitors who are not signed in see a homepage at `/` instead of the sign-in page.
  - Animated drawings show one sale going from enquiry to payment, and what CRM, Inventory, Accounting and the setup do.
  - "Imagine without Oboo" swaps the app icons for the paper tools they replace. "View all apps" lists all 13 and says which are still coming.
  - The logo forms as you scroll, and the one at the end of the page keeps moving.
  - Two rows of drawn shopkeepers pass by at the end of the page, and the headline names the one in the middle. They are made up, and the page says so.
  - The footer lists every app, the kinds of business and the ways to start. It has no link that leads nowhere.
  - Each film has a pause button. For people who ask their device for less motion, nothing moves until they press play.

- **Sign-up as a story:** choosing apps, a short form, and then your shop opens.
  - Every app you choose moves into a drawn building with its own window and person. Apps that aren't built yet get a window with the blind half down.
  - The company name appears on the shop sign while you type. After the form, the sign is painted and the apps move in one by one. The scene can be skipped.
  - The kind of business picked on the homepage is already chosen. A refresh or the Back button doesn't lose anything.
  - The currency follows the country. All 243 countries and territories are listed, not only 16 currencies.
  - The sign-in page shows the same street in the evening.

- **A home screen that tells you how the business is doing:**
  - The greeting has a street of shops whose sky follows the time of day. One sentence says what needs attention, such as late invoices.
  - Every app tile shows its own figure, such as "3 open deals". In a new company it says what to do first.
  - A sales chart for 30 days or 12 months, also as a table and with the arrow keys.
  - Unpaid invoices, with the late ones first.
  - Products that are running low, and what is on the way.
  - People see only the figures and activity of the apps their role can read.
- **Low stock level** on products. Existing products have none, and warn only when they run out.
- **App screens in the drawn style of the home screen:**
  - Each app has its own colour, drawing and one sentence about what needs attention.
  - Orders, invoices, deals and transfers show their steps as a road: a van for a sale, a truck for a purchase, a scooter for a deal and a coin for an invoice, which stops part of the way when part is paid. One button does the next step, and the line next to it says what is still to do.
  - Contacts, products, deals and transfers open on their own page instead of a small window, with everything that belongs to them.
  - Search, filters and counts in every list, kept in the address, so Back returns to the same list.
  - CRM: a board and a list, sorting, lost deals that can be found and opened again, a stage of your own, and a short celebration when a deal is won.
  - On a phone, lists and order lines turn into cards, a swipe scrolls the board, and holding a card picks it up. The arrow keys move a card on the board.
- **A CRM each business sets up itself** (`/crm/setup`, for the owner and admins):
  - Eight ready CRMs: any business, clothing and shops, factory, wholesale, services, real estate, restaurants and events, or blank. Each brings its own stages, deal fields, tags, sources and lost reasons. A new company gets the one that fits the business picked at sign-up.
  - Drag the stages into order, rename them by typing, add or take them away. The deals of a stage that is taken away go to the stage you pick.
  - Drag fields from a shelf into the deal form: everyday ones, ready ones for trades (size, occasion, quantity, sample sent, property type, guests and more), or your own as text, number, money, date, a list of choices, or yes/no. Up to 4 show on the cards of the board, and any can be marked "must fill".
  - Tags, sources and lost reasons are chips you add, remove and drag into order.
  - A live example card and form show the result. Nothing changes until Save, and Undo goes back step by step.
  - A field taken off the form keeps what was written in it. Adding it again brings it back.
- **CRM board:** the owner and admins drag a stage by its grip, or use its menu to rename, move or remove it. Cards show the fields picked for them and their tags. New filters for tags, sources and deals closing this week. Search also looks in tags and the company's own fields.
- **CRM reports:** open deals by stage and by closing month, win rate, wins by source and why deals were lost.
- **CRM everywhere:** Home shows the deals that should close this week, the late ones first. A contact's page lists its deals by stage and adds a new one. Settings → Apps links to the CRM setup. Confirming a quotation made from a deal wins the deal. Losing a deal offers the company's own reasons.
- **Notes and follow-ups on every record:** a note for the team, or a call, email, meeting or to-do for a day and a person. Each record shows them next to its history. "Follow-ups" in the top bar lists what is due today and what is late, and opens the record.
- **A sample shop to try every app** (`/sample`, for the owner and admins):
  - While a company is empty, Home offers "Open the sample shop". The same button is always in Settings → Company.
  - It opens "Mitti Mugs (sample)", a made-up pottery shop with 12 customers, 3 vendors, 14 products, 14 deals, about 60 orders and 8 purchases from the last 12 months, with their deliveries, invoices, payments, notes and follow-ups. Some invoices are late or part paid, and three products are running low.
  - It is filled through the same steps a person would take, so the books balance and the stock adds up. A window ticks off each step while it fills.
  - It uses the company's currency, country, time zone and apps, and only the apps that are switched on get data.
  - A yellow strip on every page says it is made up, leads back to the real company and removes it. The company menu marks it "Made up".
  - Each person has at most one. Nobody else can open it, and nobody can be added to it. Removing it deletes only the sample.
- **A 30-second promo video** ([`apps/video`](apps/video/README.md), made from code with Remotion; `npm run video`):
  - A made-up textile seller gets an order for 250 metres of printed lawn. The video follows it through quote, delivery, invoice and payment, and ends on the home screen. Money is in dollars.
  - Every scene is drawn new for the video. Only the Oboo logo comes from the app.
  - A woman's voice reads one line per scene, with subtitles, and sings "du-du-du-du-du" at the end while dots hop on the end card.
  - Everything that moves in has its own short sound: a whoosh with each wipe, pops as cards appear, a click and a ding when the quote is confirmed, coins, a stamp and a ding for the payment, and a shimmer when the logo writes itself. Energetic, polished technology music runs underneath; its beat comes in with the first wipe, and it steps back while the voice speaks.
  - The voice, the effects and the music are made with ElevenLabs. On its free plan the video is for private use only, and the end card credits ElevenLabs. The end card also says the two businesses are made up.
  - The video and its sound are not kept in git. They are made again as the video's README says.
- **A two-minute explainer video** ([`apps/video`](apps/video/README.md); `npm run video:explainer`):
  - It explains the whole system for a big audience: the problem, the 13 apps as one system, setting up, each app with a small moving example, the home screen, the AI helper and safety.
  - It ends with a made-up clothing manufacturer: 200 kurtas go from deal to quote, are made, ship, are invoiced and paid, and show on the home screen.
  - A woman's voice with subtitles. A quick sung "tu-tu-tu... done!" marks each finished job, and she sings "du-du-du-du-du" at the end.
  - Every moving element has its own sound, and new bright tech-pop music runs underneath, stepping back while she speaks.
  - The voice, effects and music are made with ElevenLabs and are not kept in git.
- **Website app** (`/website`): a company builds its own small website by dragging blocks, with no code.
  - Seven blocks: a top banner with a drawn picture, text, "why us" points, products, a picture, customer words and a contact form.
  - Drag a block from the shelf onto the page, drag blocks into order, or tap a block to add it. Click a block on the page to change its words. The page shows at computer or phone width while you build it.
  - Four colour themes, the site name, pages with their own address, a menu in the order you drag the pages, and pages that stay hidden until you show them.
  - A new site starts with a Home, About us and Contact page, worded for the kind of business. The site stays offline until "Put online".
  - Visitors see the site at `/site/<company address>`, without signing in. The products block shows the products of the Products app with their price.
  - A message sent through the contact form becomes a new deal in the CRM with "Website" as its source, or a contact when the company has no CRM. A hidden trap field stops simple robots, and one address can send 5 messages in 10 minutes.
  - Links can only go to a page of the site, a place on the page, a web address, an email or a phone number, so no script can hide in a button.

- **Safer sign-in** (Settings → Users and the new My account tab):
  - **Forgot password:** "Forgot your password?" on the sign-in page emails a link that works once, for 30 minutes. It says the same for any address, so nobody learns who has an account. Choosing a new password signs out every other device.
  - **Invitations instead of passwords typed for someone:** invite a person by name, email and role. They get an email with a link that works 7 days and choose their own password, or join with the account they have. Waiting invitations show in the list with Copy link (for WhatsApp), Send again and Cancel.
  - **2-step sign-in** with an authenticator app (Google Authenticator, Microsoft Authenticator, 2FAS…): scan a QR code, type the code, keep 10 backup codes. After the password, the app's code is asked. Five wrong codes wait 15 minutes. Turning it off needs the password and a code.
  - **The owner can ask everyone to use 2-step.** People without it see one screen to set it up before the apps open.
  - **My account:** change your password, see the devices you are signed in on, and sign out everywhere else.
  - Emails go through an email service (`SMTP_URL`). Until one is set, development keeps them in a test Mailbox at `/mailbox`.

- **Quotations and invoices on paper, discounts and price lists** (Sales and Accounting):
  - **A discount on every line**, as a percentage. It is taken off before rounding, once, so totals stay exact to the cent even on big orders. Invoices made from an order keep the discounts, and documents show what the customer saves.
  - **Price lists** (Sales → Price lists, for the owner and admins): a percentage off everything, plus fixed prices for chosen products, also "from 10 pieces, 36 each". A customer gets a list on their contact; their quotations use it, and the quotation form can switch to another list or to normal prices. Prices typed by hand are left alone.
  - **PDF** for quotations, sales orders and customer invoices: a deep orange band with the company's name, who it is for, the lines with discount and tax, the totals and what is left to pay. Long documents run onto more pages.
  - **Send by email** with the PDF attached. The form fills in the customer's address, a subject and a message to change. Answers go to the person who sent it. A quotation becomes "sent"; an invoice can be sent once it is posted. Each email is written to the activity log.
  - The test Mailbox shows attached files and opens them.

- **Three more apps: Employees, Projects and Helpdesk**, simple first versions that can be installed and used:
  - **Employees:** the team with job, department, phone, email and start day. Filter by department, search, and mark someone as left without losing their record. Managers and admins change it; others only look.
  - **Projects:** a project for a customer or for yourself, with a deadline. Each project opens a board with To do, Doing and Done. Tasks get a person from the company and a day; buttons move them between columns, also on a phone. The project card shows how many tasks are done and turns red when the deadline has passed.
  - **Helpdesk:** a customer's problem becomes a numbered ticket (T00001) with a priority and a person who handles it. Urgent tickets come first, solved ones last. "Mark solved" closes it, and it can be opened again.
  - Each has its own colour, drawing and one sentence about what needs attention. Opening, solving and leaving are written to the activity log.

- **Manufacturing and Point of Sale**, simple first versions, so all 13 apps can be used:
  - **Manufacturing:** a recipe says which parts make a product, such as 5 m fabric and 1 thread for 2 suits. An order shows before you start whether the parts are in stock and what is short. "Make it" takes the parts out of stock and puts the product in, in one step, and refuses when a part is missing.
  - **Point of Sale:** tap products into the sale, choose cash or card and take the payment. Prices and tax come from the products, the goods leave stock at once, and selling more than is on hand is refused. The day's sales and takings by cash and card are on the same screen.
  - **Point of Sale and Accounting work together:** with both installed, each counter sale becomes a posted invoice (the sale number is its reference), paid in cash or by bank for a card. Sales without a customer go to a "Walk-in customer" contact.

- **Two AI voice agents, run by ElevenLabs** (optional: they show only when their agent ids are set when the web app is built):
  - **"Talk to Oboo" on the homepage:** visitors type or speak a question about Oboo and get a short answer by voice or text. When they want to start, it opens the sign-up page. It knows only what its prompt says about Oboo, never any company's data.
  - **"Ask Oboo" in the top bar:** asks about the company, such as "aaj ki sale?" or "which products are running low?", in English or Roman Urdu. It reads `GET /assistant/summary`, which holds only what the person's role may read, and it can open an app's page. It never changes anything.
  - Typing uses a text-only conversation; the microphone button starts a spoken one, which can be muted or stopped. The audio worklets are served by Oboo itself, so the page still allows only its own scripts.

### Changed

- Adding a person with a temporary password is gone: people are invited by email and choose their own password. `POST /users` is replaced by `POST /invitations`.
- In production, `SECRET_KEY` is now required (see DEPLOYMENT.md).

- Pictures from `https://` addresses may now show in the web app (the page's content security policy allows them), for the picture block of the Website app.

- `GET /dashboard` returns `apps`, `sales`, `unpaid`, `lowStock` and `recent` instead of `kpis`.
- Lists return `next` (the next follow-up) for each row, and most return `counts`. Orders and invoices can be filtered by what they wait for (`show=`). See [API](docs/API.md#lists).
- `POST /crm/stages` needs the new `crm.setup` permission (owner and admins). Users keep adding and moving deals.
- Deals have `closingDate`, `source`, `tags`, `custom` and `closedAt`. New deals are checked against the company's CRM setup, see [API](docs/API.md#crm).
- `GET /crm/leads` leaves out lost deals unless `status=lost` or `status=all` is asked for. A lost deal no longer takes a place in its column, and moving it opens it again.
- Stock history says which transfer and which contact each move belongs to, and counts show `(+46)` instead of `(+46.000)`.
- The amount at the top of an order or invoice is exact, such as $85.50. Deals stay rounded.
- The time zone in Settings → Company is a list, because it now decides which day a sale belongs to.
- **One page instead of a four-step wizard:** it replaces the old sign-up form and setup wizard. The time zone comes from the device, and the fiscal year starts in January. Both can be changed in Settings → Company.
- A lost connection now says so, instead of "Failed to fetch".
- **New logo:** four rounded orange pieces with the Oboo lettering, in the app header, the sign-up and sign-in pages, and the favicon.
- **New look:** orange and white replace the cyan theme, in the buttons, links and tabs.
- **App icons:** each of the 13 apps has its own colourful icon, used on the home screen, the app switcher, the sign-up page and Settings.
- **Status colours:** "Sent", "Ready" and "Open" are blue and warnings are yellow, so they don't look like the orange brand colour. Success messages are teal.
- Signing in opens a real company, not the sample shop. `/auth/me` and the company list say which company is a sample.
- Posted journal entries and their lines can't be deleted in the database, not even by the platform. The only exception is removing a sample company as a whole (migrations `0005` and `0006`).

### Fixed

- Settings → Apps no longer runs off the right edge at phone size.
- Orders, invoices and bills saved without a date get the company's day, not the server's. A shop in Karachi no longer saw "Dec 14" next to "Confirmed Dec 15".
- Only colleagues of the same company can be made owner of a deal.
- The heading of a board column is only the stage name, so screen readers no longer read the buttons in it as part of the name.
- After switching company from the menu, the screen shows the new company at once instead of the old one's figures until a reload.
- Sign out opens the sign-in page at once. Before, the home screen stayed with empty tiles until a reload, and the next person to sign in on that browser could see the last company's figures for a moment.

## [0.1.0] - 2026-12-13

First MVP, covering roadmap phases 0–4.

### Added

- **Platform**
  - Signup creates a company with an owner. Login and logout. Switching between companies.
  - Session cookies with CSRF protection and Bearer tokens.
  - Rate-limited authentication.
  - Roles (owner, admin, manager, user, viewer) with wildcard permissions.
- **Multi-tenancy**
  - Shared schema with `tenant_id`.
  - PostgreSQL row-level security through the `oboo_app` role.
  - Same-tenant composite foreign keys.
- **Module system**
  - A catalog of 13 apps: 7 available, 6 planned with a roadmap page.
  - Dependency resolution, idempotent install hooks, uninstall that keeps data.
  - Bridges between apps.
- **Setup wizard**
  - Industry presets.
  - A drag-and-drop workspace builder (pointer and keyboard), with automatic dependencies.
  - Company details step.
- **Home**
  - KPIs and recent activity.
  - A personal launcher order by drag and drop. The company default order is set in Settings.
- **Contacts and Products,** with search, archiving and the on-hand quantity.
- **CRM:** a kanban with drag-and-drop stages, won/lost with a reason, weighted pipeline, lead → quotation.
- **Sales:** quotations with exact per-line tax, sending, confirmation, cancellation, invoicing.
- **Purchase:** RFQs, confirmation, receipts, vendor bills.
- **Inventory**
  - Warehouse and locations, receipts, deliveries and adjustments.
  - A move ledger with quants.
  - Negative-stock protection with row locks; history.
- **Accounting**
  - A starter chart of accounts and journals.
  - Invoices and bills with draft → posted, payments, journal entries, trial balance.
  - Balanced and immutable posted entries, enforced by the database.
- **Settings:** apps (install, remove, order), users and roles, company settings, activity log.
- **Delivery**
  - Docker images for the API and the web app (nginx).
  - Docker Compose with PostgreSQL 17.
  - GitHub Actions CI: format, typecheck, tests, build, audit, image build and a smoke test.
  - Dependabot.
- **Docs:** architecture, ADRs, database, modules, API, deployment, security, testing, roadmap, commercialization, contributing.

### Verified

Observed on 2026-12-13, Node 26, Windows:

- `npm run typecheck`: pass.
- Tests: shared 8/8, API 44/44.
- `npm run build`: pass.
- Not run locally: the Docker images and compose file, because Docker isn't installed on the development machine. CI covers them.
