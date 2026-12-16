# API reference (v1)

- **Base URL:** `/api/v1`.
- **Format:** JSON in and out.
- **Numbers:** money and quantities are returned as **strings** (for example `"24.00"`) to preserve exact precision. Send them as JSON numbers.

## Authentication

| Client     | How                                                                                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser    | `POST /auth/login` sets the `oboo_sid` cookie (httpOnly, SameSite=Lax, Secure in production). Every non-GET request must also send the header `x-oboo-csrf: 1` |
| API client | Send `Authorization: Bearer <session token>`. The CSRF header isn't required. Per-tenant API keys come in phase 8                                              |

`/auth/signup` and `/auth/login` are rate-limited (`AUTH_RATE_LIMIT` per minute per IP).

## Errors

```json
{ "error": { "code": "validation_error", "message": "Name is required", "details": [...] } }
```

| Status | Meaning                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------- |
| 400    | Invalid input (zod issues in `details`)                                                                                    |
| 401    | Not signed in                                                                                                              |
| 403    | Missing permission, `module_not_installed`, or blocked by row-level security                                               |
| 404    | Not found, which includes records owned by another tenant                                                                  |
| 409    | Conflict: duplicate, wrong state (for example confirming a cancelled order), insufficient stock, or an app with dependents |

## Endpoints

### Lists

- Every list of contacts, products, deals, orders and invoices gives each row `next`: the follow-up of that record that is due first (`{ id, kind, text, dueDate, dueIn, assigneeId, assigneeName }`, with `dueIn` in days and negative once it is late), or `null`.
- The lists of contacts, products, orders and invoices also return `counts`, worked out for the whole company and not only for the rows returned. The screens use them for the numbers on their filter buttons and for the sentence at the top.
- `show=` picks what a document is waiting for. The values are listed with each app below.

The permission column shows the guard. Every endpoint except `/auth/*`, `/health` and `/ready` also needs a signed-in user with an active company, and the module must be installed.

### Auth and session

| Method | Path                   | Notes                                                                                                                                                            |
| ------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/signup`         | `{ companyName, name, email, password }` creates the tenant, the owner, system roles and the core apps                                                           |
| POST   | `/auth/login`          | `{ email, password, tenantSlug? }`. Opens a real company first, never the sample company. With 2-step on, it answers `{ twoFactor: { ticket } }` and no session  |
| POST   | `/auth/login/code`     | `{ ticket, code }`: the 6-digit code or a backup code. The ticket lasts 5 minutes and works once (401 `ticket_expired`). 5 wrong codes lock for 15 minutes (429) |
| POST   | `/auth/forgot`         | `{ email }`. Always `{ ok: true }`. Emails a link to `/reset#<token>` that works once for 30 minutes; 3 an hour at most                                          |
| POST   | `/auth/reset/check`    | `{ token }` → `{ email }`, or 410 `link_expired`                                                                                                                 |
| POST   | `/auth/reset`          | `{ token, password }`. Signs out every device, then signs in (or asks for the 2-step code)                                                                       |
| POST   | `/auth/invite/check`   | `{ token }` → `{ company, inviter, name, email, role, hasAccount, signedInAs }`, or 410                                                                          |
| POST   | `/auth/invite/accept`  | `{ token, name, password }` for a new person. 409 `has_account` when the email has an account                                                                    |
| POST   | `/auth/invite/join`    | `{ token }`, signed in as the invited email (else 403 `wrong_account`)                                                                                           |
| POST   | `/auth/logout`         |                                                                                                                                                                  |
| GET    | `/auth/me`             | User, active tenant, role, permissions, installed modules, preferences, companies, sample                                                                        |
| POST   | `/auth/switch-company` | `{ tenantId }`. Must be a member. 409 for a sample company that is still being filled                                                                            |

### Platform

| Method    | Path                                              | Permission                            | Notes                                                                                                                           |
| --------- | ------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| GET       | `/modules`                                        | none                                  | Catalog with `installed` and `position`                                                                                         |
| POST      | `/setup`                                          | `modules.manage`                      | `{ industry, modules[], company: { name, settings } }` finishes the setup                                                       |
| POST      | `/modules/:key/install`                           | `modules.manage`                      | Returns `{ added[], me }`                                                                                                       |
| POST      | `/modules/:key/uninstall`                         | `modules.manage`                      | 409 with `details.dependents` if other apps need it                                                                             |
| PUT       | `/modules/order`                                  | `modules.manage`                      | `{ modules[] }`: company default launcher order                                                                                 |
| PUT       | `/me/preferences`                                 | none                                  | `{ appOrder[] }`: personal launcher order                                                                                       |
| GET / PUT | `/company`                                        | read: none · write: `settings.manage` | Name and settings (currency, country, timezone, fiscalYearStartMonth, allowNegativeStock)                                       |
| GET       | `/users`                                          | none                                  | `{ items, invites, requireTwoFactor }`: members (with `twoFactor`), invitations waiting                                         |
| POST      | `/invitations`                                    | `users.manage`                        | `{ name, email, role }` → `{ id, link, emailSent }`. The link `/join#<token>` works 7 days                                      |
| POST      | `/invitations/:id/resend` · `/link`               | `users.manage`                        | A new link, emailed or returned to copy. The older link stops working                                                           |
| DELETE    | `/invitations/:id`                                | `users.manage`                        | Cancels it                                                                                                                      |
| PUT       | `/company/two-factor`                             | the owner                             | `{ required }`. The owner must have 2-step on first. Then members without it get 403 `two_factor_required` until they set it up |
| GET       | `/account`                                        | signed in                             | Name, email, when the password changed, 2-step state and backup codes left, signed-in devices                                   |
| POST      | `/account/password`                               | signed in                             | `{ current, password }`. Other devices are signed out                                                                           |
| POST      | `/account/sign-out-others`                        | signed in                             | → `{ signedOut }`                                                                                                               |
| POST      | `/account/two-factor/start` · `/confirm` · `/off` | signed in                             | Start gives `{ key, url }` for the app; confirm `{ code }` gives 10 backup codes once; off needs `{ password, code }`           |
| GET       | `/dev/mailbox`                                    | none                                  | Only in development without `SMTP_URL`: the emails Oboo would have sent                                                         |
| GET       | `/dev/mailbox/:id/files/:n`                       | none                                  | The same: opens an email's attached file, such as a quotation PDF                                                               |
| PUT       | `/users/:id/role`                                 | `users.manage`                        | You can't change your own role or the owner's                                                                                   |
| GET       | `/roles`                                          | none                                  |                                                                                                                                 |
| GET       | `/dashboard`                                      | none                                  | The home screen's figures, see below                                                                                            |
| GET       | `/assistant/summary`                              | none                                  | What the in-app AI helper may know, see below                                                                                   |
| GET       | `/audit-logs?limit=`                              | `settings.manage`                     |                                                                                                                                 |

`GET /dashboard` returns only what your role and the installed apps allow. Days and months are counted in the company's time zone, and totals are in the company's currency.

- `apps`: one figure per app, such as `crm` (open deals), `sales` (open quotations), `inventory` (transfers to process), `purchase` (orders to receive) and `accounting` (what you owe vendors).
- `sales`: confirmed orders with tax, as `days[30]` and `months[12]` of `{ date, amount, orders }`, and `daysBefore`, the total of the 30 days before those.
- `unpaid`: `{ count, lateCount, total, late, items[5] }`. The items are posted customer invoices, the longest overdue first. `dueIn` is in days and is negative once an invoice is late.
- `lowStock`: `{ count, items[6] }`, the emptiest first. `available` is on hand minus what is promised to customers.
- `deals`: with CRM, `{ count, lateCount, total, openCount, openTotal, items[5] }`. The open deals that should close within 7 days, the late ones included, ordered by closing date. `dueIn` is in days.
- `recent`: the last five things that happened in the apps you can read.

`GET /assistant/summary` is what the in-app AI helper ("Ask Oboo") reads before it answers. It holds figures only, no email addresses, phone numbers or notes, and like `/dashboard` only the apps your role can read; the others are `null`.

- `today`, `currency`, `company`, `user`, and `appsInstalled` (the installed apps you can read).
- `waitingPerApp`: the same figures as `apps` above.
- `sales`: `{ today, last7Days, thisMonth }`, each `{ amount, orders }`.
- `unpaidInvoices`: `{ count, total, lateCount, lateTotal, top[5] }`, each `{ number, customer, left, dueInDays }`.
- `lowStock`: `{ count, top[5] }`, each `{ product, available, unit, lowStockLevel, incoming }`.
- `openDeals`: `{ count, expectedTotal, closingThisWeek, late }`.
- `helpdesk`: `{ new, open, urgent }`. `manufacturing`: `{ ordersWaiting }`. `pointOfSale`: `{ salesToday, totalToday, cash, card }`, by the company's clock.

### Sample company

A made-up pottery shop, "Mitti Mugs (sample)", with a year of work in it, to try every app without touching the real company. It belongs to the person who opened it: nobody else is a member, and nobody can be added. One per person.

| Method | Path             | Permission                           | Notes                                                                                                                  |
| ------ | ---------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| POST   | `/sample`        | `company.sample` (owners and admins) | Opens it from the current company, with its currency, country, time zone and apps. Returns the state, see below        |
| POST   | `/sample/next`   | signed in                            | Fills the next step and returns the state. While another request fills, it returns at once with `busy: true`           |
| POST   | `/sample/remove` | signed in                            | Removes your sample company with everything in it. Whoever was in it goes back to the real company. Returns `/auth/me` |

The state is `{ id, name, originId, originName, steps[{ key, label }], done, ready, busy }`. The steps are the ones the apps allow, in order: `contacts`, `products`, `purchases` (Purchase), `deals` (CRM), `sales` (Sales), `money` (Sales with Inventory or Accounting), `notes`. Call `/sample/next` until `ready`, then `/auth/switch-company`.

- Each step makes its records through the app's own routes, with a session of the person that lives only for that step. Then the times of what it made move back to the day it happened in the story, from 12 months ago to today. Posted journal entries keep their times: their dates come from the invoices and payments.
- `POST /sample` again: a ready or busy sample is returned as it is; one that stopped halfway is removed and opened afresh. A step that fails removes the sample (500 `sample_failed`), and nothing else is changed.
- In the sample company, `/auth/me` has `tenant.sample: { originId, originName }`, and `POST /invitations` and `POST /sample` are refused. `/auth/me` always has `sample`: your sample's state, or null. `companies[].sample` marks it, and a sample still being filled isn't listed.

### Contacts and products

| Method                      | Path                                                               | Permission                                                   |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------ |
| GET                         | `/contacts?search=&role=customer\|vendor&archived=&limit=&offset=` | `contacts.read`. Search looks in name, email, phone and city |
| GET / POST                  | `/contacts/:id`, `/contacts`                                       | read / `contacts.write`                                      |
| PATCH                       | `/contacts/:id`                                                    | `contacts.write` (partial: only the fields sent are changed) |
| DELETE                      | `/contacts/:id`                                                    | `contacts.write` (archives)                                  |
| GET                         | `/products?search=&archived=`                                      | `products.read` (includes `onHand`)                          |
| GET / POST / PATCH / DELETE | `/products/:id`, `/products`                                       | `products.read` / `products.write`                           |

`lowStockLevel` on a product is optional. Once no more than that many are available, the product counts as running low. With `null`, it counts only when the stock has run out.

### CRM

| Method             | Path                            | Permission    | Notes                                                                                                      |
| ------------------ | ------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------- |
| GET                | `/crm/setup`                    | `crm.read`    | The company's CRM: `template`, `fields[]`, `tags[]`, `sources[]`, `lostReasons[]`, `stages[]` with `deals` |
| PUT                | `/crm/setup`                    | `crm.setup`   | The whole setup at once, see below                                                                         |
| GET                | `/crm/stages`                   | `crm.read`    |                                                                                                            |
| POST               | `/crm/stages`                   | `crm.setup`   | `{ name }`. Goes in front of Won. Up to 12 stages                                                          |
| PATCH              | `/crm/stages/:id`               | `crm.setup`   | `{ name }`. Won can be renamed too                                                                         |
| POST               | `/crm/stages/order`             | `crm.setup`   | `{ ids[] }`: every open stage once. Won stays last                                                         |
| POST               | `/crm/stages/:id/remove`        | `crm.setup`   | `{ moveTo? }`: needed when the stage has deals. Won and the last open stage can't be removed               |
| GET                | `/crm/leads?status=&partnerId=` | `crm.read`    | Open and won leads. `status=open\|won\|lost\|all` picks others                                             |
| GET / POST / PATCH | `/crm/leads/:id`, `/crm/leads`  | read / write  | Also `closingDate`, `source`, `tags[]` and `custom` (the company's own fields), checked against the setup  |
| POST               | `/crm/leads/:id/move`           | `crm.write`   | `{ stageId, position }`. A won stage wins the lead. Moving a lost lead opens it again                      |
| POST               | `/crm/leads/:id/won` · `/lost`  | `crm.write`   | `/lost` takes `{ reason? }`                                                                                |
| GET                | `/crm/summary`                  | `crm.read`    | Open, won, pipeline, weighted                                                                              |
| GET                | `/crm/report`                   | `crm.read`    | Open deals by stage and by closing month, win rate, wins by source, lost reasons                           |
| POST               | `/crm/leads/:id/quotation`      | `sales.write` | Needs Sales. Creates a quotation, and the customer if needed                                               |

`crm.setup` belongs to the owner and admins only. Users and viewers get 403 on the setup and on every stage change.

`PUT /crm/setup` takes `{ template, stages: [{ id?, name }], moves: { stageId: stageId }, fields[], tags[], sources[], lostReasons[] }`. A stage without `id` is new. A saved stage that is left out is removed; if it has deals, `moves` says which kept stage they go to. Each field is `{ key?, label, kind, options[], onCard, required }`:

- `key` is one of the everyday fields (contact name, phone, email, closing date, source, tags, chance of winning, priority), one of the ready fields for trades (size, occasion, quantity and others), a field saved before, or missing for a new field of the company's own.
- `kind` is `text`, `number`, `money`, `date`, `list` (with 2 to 30 `options`) or `yesno`. The kind of a saved field can't change.
- At most 20 fields and 4 `onCard`. Labels are unique.
- A field left out is hidden, not deleted: the deals keep what was typed in it, and adding it again brings it back.

On a deal, `custom` holds the company's fields by key. Values are checked by kind (money is rounded to the cent, a list value must be one of its options). An empty value removes it. `source` and `tags` must be on the company's lists, but a deal keeps a tag or source that was taken off the list later. A field marked `required` must be filled on a new deal; an old deal is only checked on the fields that are sent.

When a quotation made from a deal is confirmed in Sales, the deal is won.

### Sales and purchase

| Method     | Path                                                                         | Permission                         | Notes                                                                                                                                                                                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET        | `/sales/orders?status=quotations\|draft\|sent\|confirmed\|cancelled&search=` | `sales.read`                       | `show=quotations\|to_deliver\|to_invoice\|to_pay`, `partnerId=`, `leadId=`. Each row has `amountPaid`                                                                                                                                                                                                                         |
| POST       | `/sales/orders`                                                              | `sales.write`                      | `{ partnerId, priceListId?, orderDate?, notes?, lines: [{ productId?, description?, quantity, unitPrice?, taxRate?, discount? }] }`. Price and tax default from the product; left out, `priceListId` is the customer's own list and `null` means normal prices. A line without a price takes price and discount from the list |
| GET / PUT  | `/sales/orders/:id`                                                          | read / write                       | PUT only while draft or sent                                                                                                                                                                                                                                                                                                  |
| POST       | `/sales/orders/:id/send` · `/confirm` · `/cancel`                            | `sales.write`                      | Confirm creates a delivery when Inventory is installed. Cancelling is refused once goods have been delivered                                                                                                                                                                                                                  |
| GET        | `/sales/orders/:id/pdf?download=1`                                           | `sales.read`                       | The quotation or sales order as a PDF. `download=1` saves it as a file instead of showing it                                                                                                                                                                                                                                  |
| POST       | `/sales/orders/:id/email`                                                    | `sales.write`                      | `{ to, subject, message? }`. Emails the PDF, marks a draft quotation as sent. 20 a minute. Refused for a cancelled order                                                                                                                                                                                                      |
| GET        | `/sales/price-lists`                                                         | `sales.read`                       | Active price lists with their fixed prices (`productName`, `minQuantity`, `price`)                                                                                                                                                                                                                                            |
| POST / PUT | `/sales/price-lists`, `/sales/price-lists/:id`                               | `sales.setup` (owner, admin)       | `{ name, discount, items: [{ productId, minQuantity, price }] }`. PUT replaces the fixed prices                                                                                                                                                                                                                               |
| DELETE     | `/sales/price-lists/:id`                                                     | `sales.setup`                      | Archives the list and takes it off customers. Quotations that used it keep its name                                                                                                                                                                                                                                           |
| POST       | `/sales/orders/:id/invoice`                                                  | `sales.write`                      | Needs Accounting. Creates a draft invoice                                                                                                                                                                                                                                                                                     |
| GET / POST | `/purchase/orders`, `/purchase/orders/:id`                                   | `purchase.read` / `purchase.write` | The list takes `show=requests\|to_receive\|to_bill\|to_pay`                                                                                                                                                                                                                                                                   |
| POST       | `/purchase/orders/:id/confirm` · `/cancel`                                   | `purchase.write`                   | Confirm creates a receipt when Inventory is installed                                                                                                                                                                                                                                                                         |
| POST       | `/purchase/orders/:id/bill`                                                  | `purchase.write`                   | Needs Accounting. Creates a draft vendor bill                                                                                                                                                                                                                                                                                 |

### Inventory

| Method | Path                                                                      | Permission        | Notes                                                                                 |
| ------ | ------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------- |
| GET    | `/inventory/warehouses`                                                   | `inventory.read`  | Warehouses and locations                                                              |
| GET    | `/inventory/stock`                                                        | `inventory.read`  | Per storable product: `onHand`, `incoming`, `outgoing`, `lowStockLevel`               |
| GET    | `/inventory/transfers?kind=&status=&search=` · `/inventory/transfers/:id` | `inventory.read`  | Search looks in the number, the order and the contact                                 |
| POST   | `/inventory/transfers/:id/validate` · `/cancel`                           | `inventory.write` | Validate locks quants and refuses negative stock unless the company allows it         |
| POST   | `/inventory/adjustments`                                                  | `inventory.write` | `{ productId, countedQuantity, locationId? }`                                         |
| GET    | `/inventory/moves?productId=`                                             | `inventory.read`  | Done moves, newest first, with `transferNumber` and `partnerName` (empty for a count) |

### Accounting

| Method | Path                                                        | Permission         | Notes                                                                                                                                                    |
| ------ | ----------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/accounting/accounts` · `/accounting/journals`             | `accounting.read`  |                                                                                                                                                          |
| GET    | `/accounting/invoices?kind=out_invoice\|in_invoice&status=` | `accounting.read`  | `show=drafts\|to_pay\|late\|paid`, `search=`, `partnerId=`. Each row has `dueIn` in days                                                                 |
| POST   | `/accounting/invoices`                                      | `accounting.write` | `{ kind, partnerId, invoiceDate?, dueDate?, reference?, lines[] }` creates a draft. Without a date it is today in the company's time zone, as for orders |
| GET    | `/accounting/invoices/:id`                                  | `accounting.read`  | Includes lines and payments                                                                                                                              |
| POST   | `/accounting/invoices/:id/post`                             | `accounting.write` | Assigns the number and writes the journal entry                                                                                                          |
| GET    | `/accounting/invoices/:id/pdf?download=1`                   | `accounting.read`  | Customer invoices only. A draft prints as "Draft invoice"                                                                                                |
| POST   | `/accounting/invoices/:id/email`                            | `accounting.write` | `{ to, subject, message? }`. Only once the invoice is posted. 20 a minute                                                                                |
| POST   | `/accounting/invoices/:id/payments`                         | `accounting.write` | `{ amount, date?, method: bank\|cash }`. Overpayment is refused                                                                                          |
| GET    | `/accounting/entries?limit=`                                | `accounting.read`  | Entries with their lines                                                                                                                                 |
| GET    | `/accounting/trial-balance`                                 | `accounting.read`  | Per-account debit, credit and balance; `balanced`                                                                                                        |

### Website

| Method | Path                             | Permission      | Notes                                                                                                                               |
| ------ | -------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/website`                       | `website.read`  | `{ site: { name, theme, published }, address, pages[] }`. `address` is the company's address in `/site/<address>`                   |
| PATCH  | `/website`                       | `website.write` | `{ name?, theme?: sunset\|ocean\|garden\|berry, published? }`                                                                       |
| POST   | `/website/pages`                 | `website.write` | `{ title, slug }` adds a hidden page. A taken `slug` is a 409                                                                       |
| GET    | `/website/pages/:id`             | `website.read`  | The page with its `blocks[]`                                                                                                        |
| PATCH  | `/website/pages/:id`             | `website.write` | `{ title?, slug?, published?, blocks? }`. Blocks are checked by `sitePageSchema`; the home page can't be hidden                     |
| POST   | `/website/pages/order`           | `website.write` | `{ ids[] }`: every page once, in the order of the menu                                                                              |
| DELETE | `/website/pages/:id`             | `website.write` | Not the home page                                                                                                                   |
| GET    | `/public/sites/:address`         | none            | `?page=<slug>`, the home page without it. `{ site, currency, menu[], page, products[] }`. 404 while the site or the page is offline |
| POST   | `/public/sites/:address/contact` | none            | `{ name, email, phone?, message, page? }`. Becomes a CRM deal (source "Website"), or a contact without the CRM. 5 per 10 minutes    |

### Employees, Projects and Helpdesk

A person chosen as `assigneeId` must be an active member of the company, or the answer is a 400.

| Method | Path                       | Permission       | Notes                                                                                                                   |
| ------ | -------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
| GET    | `/hr/employees`            | `hr.read`        | `?status=active\|left&department=&search=`. `{ items[], counts: { active, left }, departments[] }`                      |
| POST   | `/hr/employees`            | `hr.write`       | `{ name, jobTitle?, department?, email?, phone?, startDate?, notes? }`                                                  |
| PATCH  | `/hr/employees/:id`        | `hr.write`       | The same fields, partial, and `status: active\|left`                                                                    |
| GET    | `/projects`                | `projects.read`  | Open projects first, each with `tasks` and `done` counts                                                                |
| GET    | `/projects/:id`            | `projects.read`  | The project with its `tasks[]` in board order and each `assigneeName`                                                   |
| POST   | `/projects`                | `projects.write` | `{ name, partnerId?, deadline?, description? }`                                                                         |
| PATCH  | `/projects/:id`            | `projects.write` | The same fields, partial, and `status: active\|done`                                                                    |
| POST   | `/projects/:id/tasks`      | `projects.write` | `{ title, stage?: todo\|doing\|done, assigneeId?, dueDate? }`. A new task goes to the bottom of its column              |
| PATCH  | `/projects/tasks/:id`      | `projects.write` | The same fields, partial. A new `stage` puts the task at the bottom of that column; `done` records when it was finished |
| POST   | `/projects/tasks/:id/move` | `projects.write` | `{ stage, position }`: drop the task at that place in a column                                                          |
| DELETE | `/projects/tasks/:id`      | `projects.write` | The tasks below move up                                                                                                 |
| GET    | `/helpdesk/tickets`        | `helpdesk.read`  | `?status=waiting\|new\|open\|solved&search=`. Urgent first, solved last. `{ items[], counts }`                          |
| GET    | `/helpdesk/tickets/:id`    | `helpdesk.read`  | One ticket                                                                                                              |
| POST   | `/helpdesk/tickets`        | `helpdesk.write` | `{ subject, description?, partnerId?, priority?: low\|normal\|urgent, assigneeId? }`. Numbered T00001, T00002, …        |
| PATCH  | `/helpdesk/tickets/:id`    | `helpdesk.write` | The same fields, partial, and `status: new\|open\|solved`. Solving records when                                         |

### Manufacturing and Point of Sale

| Method | Path                               | Permission            | Notes                                                                                                                            |
| ------ | ---------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/manufacturing/boms`              | `manufacturing.read`  | Recipes with their `components[]` (each with `onHand`) and `canMake`: how many pieces the parts on hand are enough for           |
| PUT    | `/manufacturing/boms`              | `manufacturing.write` | `{ productId, quantity, components: [{ productId, quantity }] }`. One recipe per product: saving again replaces its parts        |
| DELETE | `/manufacturing/boms/:id`          | `manufacturing.write` |                                                                                                                                  |
| GET    | `/manufacturing/orders`            | `manufacturing.read`  | `?status=draft\|done\|cancelled`. Each order with `parts[]` (`need`, `onHand`, `missing`) and `ready`                            |
| POST   | `/manufacturing/orders`            | `manufacturing.write` | `{ productId, quantity }`. Numbered M00001; the product needs a recipe                                                           |
| POST   | `/manufacturing/orders/:id/done`   | `manufacturing.write` | Parts leave stock for the production location, the product comes in. A missing part is a 409 and nothing moves                   |
| POST   | `/manufacturing/orders/:id/cancel` | `manufacturing.write` | Only while not made                                                                                                              |
| GET    | `/pos/products`                    | `pos.read`            | `?search=`. Active products with price, tax and `onHand` (null for services)                                                     |
| GET    | `/pos/orders`                      | `pos.read`            | Today's sales and `today: { count, total, cash, card }`                                                                          |
| GET    | `/pos/orders/:id`                  | `pos.read`            | One sale with its lines                                                                                                          |
| POST   | `/pos/orders`                      | `pos.write`           | `{ lines: [{ productId, quantity }], payment?: cash\|card, partnerId? }`. Numbered P00001. Selling more than is on hand is a 409 |

### Notes and follow-ups

They hang on any record: `:entity` is one of `contact`, `product`, `lead`, `sale_order`, `purchase_order`, `transfer` and `invoice`. Reading needs the read permission of the app the record belongs to, writing its write permission, and that app must be installed. A record of another company is a 404.

| Method | Path                                | Permission | Notes                                                                                                                                                          |
| ------ | ----------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/records/:entity/:id/notes?limit=` | read       | `{ today, planned[], past[], more }`. `past` mixes notes, finished follow-ups and the activity log of the record, newest first                                 |
| POST   | `/records/:entity/:id/notes`        | write      | `{ text }`, up to 5000 characters. Kept as plain text                                                                                                          |
| DELETE | `/notes/:id`                        | write      | Only the person who wrote the note                                                                                                                             |
| POST   | `/records/:entity/:id/follow-ups`   | write      | `{ kind: call\|email\|meeting\|todo, text, dueDate, assigneeId? }`. Without `assigneeId` it is for you. The assignee must be able to read the record           |
| PATCH  | `/follow-ups/:id`                   | write      | The same fields, partial. A follow-up that is done can't be changed                                                                                            |
| POST   | `/follow-ups/:id/done` · `/undo`    | write      | The person it is for only needs read permission                                                                                                                |
| DELETE | `/follow-ups/:id`                   | write      | Not once it is done: then it stays in the history                                                                                                              |
| GET    | `/follow-ups?limit=`                | none       | `{ now, total, items[] }`: what the signed-in person still has to do, the late ones first, from the apps they can read. `now` counts what is due today or late |

### Operations

| Method | Path      | Notes                           |
| ------ | --------- | ------------------------------- |
| GET    | `/health` | Liveness: the process is up     |
| GET    | `/ready`  | Readiness: the database answers |

An OpenAPI document generated from the zod schemas is planned for phase 8, together with API keys and webhooks.
