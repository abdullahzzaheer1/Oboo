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

The permission column shows the guard. Every endpoint except `/auth/*`, `/health` and `/ready` also needs a signed-in user with an active company, and the module must be installed.

### Auth and session

| Method | Path                   | Notes                                                                                                  |
| ------ | ---------------------- | ------------------------------------------------------------------------------------------------------ |
| POST   | `/auth/signup`         | `{ companyName, name, email, password }` creates the tenant, the owner, system roles and the core apps |
| POST   | `/auth/login`          | `{ email, password, tenantSlug? }`                                                                     |
| POST   | `/auth/logout`         |                                                                                                        |
| GET    | `/auth/me`             | User, active tenant, role, permissions, installed modules, preferences, companies                      |
| POST   | `/auth/switch-company` | `{ tenantId }`. Must be a member                                                                       |

### Platform

| Method    | Path                      | Permission                            | Notes                                                                                     |
| --------- | ------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------- |
| GET       | `/modules`                | none                                  | Catalog with `installed` and `position`                                                   |
| POST      | `/setup`                  | `modules.manage`                      | `{ industry, modules[], company: { name, settings } }` finishes the setup                 |
| POST      | `/modules/:key/install`   | `modules.manage`                      | Returns `{ added[], me }`                                                                 |
| POST      | `/modules/:key/uninstall` | `modules.manage`                      | 409 with `details.dependents` if other apps need it                                       |
| PUT       | `/modules/order`          | `modules.manage`                      | `{ modules[] }`: company default launcher order                                           |
| PUT       | `/me/preferences`         | none                                  | `{ appOrder[] }`: personal launcher order                                                 |
| GET / PUT | `/company`                | read: none · write: `settings.manage` | Name and settings (currency, country, timezone, fiscalYearStartMonth, allowNegativeStock) |
| GET       | `/users`                  | none                                  | Members of the company                                                                    |
| POST      | `/users`                  | `users.manage`                        | `{ name, email, role, password }`                                                         |
| PUT       | `/users/:id/role`         | `users.manage`                        | You can't change your own role or the owner's                                             |
| GET       | `/roles`                  | none                                  |                                                                                           |
| GET       | `/dashboard`              | none                                  | KPIs for installed apps you can read, and recent activity                                 |
| GET       | `/audit-logs?limit=`      | `settings.manage`                     |                                                                                           |

### Contacts and products

| Method                      | Path                                                               | Permission                                                   |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------ |
| GET                         | `/contacts?search=&role=customer\|vendor&archived=&limit=&offset=` | `contacts.read`                                              |
| GET / POST                  | `/contacts/:id`, `/contacts`                                       | read / `contacts.write`                                      |
| PATCH                       | `/contacts/:id`                                                    | `contacts.write` (partial: only the fields sent are changed) |
| DELETE                      | `/contacts/:id`                                                    | `contacts.write` (archives)                                  |
| GET                         | `/products?search=&archived=`                                      | `products.read` (includes `onHand`)                          |
| GET / POST / PATCH / DELETE | `/products/:id`, `/products`                                       | `products.read` / `products.write`                           |

### CRM

| Method             | Path                           | Permission    | Notes                                                          |
| ------------------ | ------------------------------ | ------------- | -------------------------------------------------------------- |
| GET / POST         | `/crm/stages`                  | read / write  |                                                                |
| GET                | `/crm/leads`                   | `crm.read`    | Open and won leads for the board                               |
| GET / POST / PATCH | `/crm/leads/:id`, `/crm/leads` | read / write  |                                                                |
| POST               | `/crm/leads/:id/move`          | `crm.write`   | `{ stageId, position }`. Dropping in a won stage wins the lead |
| POST               | `/crm/leads/:id/won` · `/lost` | `crm.write`   | `/lost` takes `{ reason? }`                                    |
| GET                | `/crm/summary`                 | `crm.read`    | Open, won, pipeline, weighted                                  |
| POST               | `/crm/leads/:id/quotation`     | `sales.write` | Needs Sales. Creates a quotation, and the customer if needed   |

### Sales and purchase

| Method     | Path                                                                         | Permission                         | Notes                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET        | `/sales/orders?status=quotations\|draft\|sent\|confirmed\|cancelled&search=` | `sales.read`                       |                                                                                                                                                    |
| POST       | `/sales/orders`                                                              | `sales.write`                      | `{ partnerId, orderDate?, notes?, lines: [{ productId?, description?, quantity, unitPrice?, taxRate? }] }`. Price and tax default from the product |
| GET / PUT  | `/sales/orders/:id`                                                          | read / write                       | PUT only while draft or sent                                                                                                                       |
| POST       | `/sales/orders/:id/send` · `/confirm` · `/cancel`                            | `sales.write`                      | Confirm creates a delivery when Inventory is installed. Cancelling is refused once goods have been delivered                                       |
| POST       | `/sales/orders/:id/invoice`                                                  | `sales.write`                      | Needs Accounting. Creates a draft invoice                                                                                                          |
| GET / POST | `/purchase/orders`, `/purchase/orders/:id`                                   | `purchase.read` / `purchase.write` |                                                                                                                                                    |
| POST       | `/purchase/orders/:id/confirm` · `/cancel`                                   | `purchase.write`                   | Confirm creates a receipt when Inventory is installed                                                                                              |
| POST       | `/purchase/orders/:id/bill`                                                  | `purchase.write`                   | Needs Accounting. Creates a draft vendor bill                                                                                                      |

### Inventory

| Method | Path                                                              | Permission        | Notes                                                                         |
| ------ | ----------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------- |
| GET    | `/inventory/warehouses`                                           | `inventory.read`  | Warehouses and locations                                                      |
| GET    | `/inventory/stock`                                                | `inventory.read`  | Per storable product: `onHand`, `incoming`, `outgoing`                        |
| GET    | `/inventory/transfers?kind=&status=` · `/inventory/transfers/:id` | `inventory.read`  |                                                                               |
| POST   | `/inventory/transfers/:id/validate` · `/cancel`                   | `inventory.write` | Validate locks quants and refuses negative stock unless the company allows it |
| POST   | `/inventory/adjustments`                                          | `inventory.write` | `{ productId, countedQuantity, locationId? }`                                 |
| GET    | `/inventory/moves?productId=`                                     | `inventory.read`  | Done moves (history)                                                          |

### Accounting

| Method | Path                                                        | Permission         | Notes                                                                              |
| ------ | ----------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------- |
| GET    | `/accounting/accounts` · `/accounting/journals`             | `accounting.read`  |                                                                                    |
| GET    | `/accounting/invoices?kind=out_invoice\|in_invoice&status=` | `accounting.read`  |                                                                                    |
| POST   | `/accounting/invoices`                                      | `accounting.write` | `{ kind, partnerId, invoiceDate?, dueDate?, reference?, lines[] }` creates a draft |
| GET    | `/accounting/invoices/:id`                                  | `accounting.read`  | Includes lines and payments                                                        |
| POST   | `/accounting/invoices/:id/post`                             | `accounting.write` | Assigns the number and writes the journal entry                                    |
| POST   | `/accounting/invoices/:id/payments`                         | `accounting.write` | `{ amount, date?, method: bank\|cash }`. Overpayment is refused                    |
| GET    | `/accounting/entries?limit=`                                | `accounting.read`  | Entries with their lines                                                           |
| GET    | `/accounting/trial-balance`                                 | `accounting.read`  | Per-account debit, credit and balance; `balanced`                                  |

### Operations

| Method | Path      | Notes                           |
| ------ | --------- | ------------------------------- |
| GET    | `/health` | Liveness: the process is up     |
| GET    | `/ready`  | Readiness: the database answers |

An OpenAPI document generated from the zod schemas is planned for phase 8, together with API keys and webhooks.
