# Commercialization notes

These are planning notes, not legal advice. Get a lawyer's review before selling, and an accountant's review for each country where Oboo will be sold as accounting software.

## 1. Name and trademark: action needed

**"Oboo" hasn't been cleared.** Two concrete risks:

- It's one letter away from **"Odoo"**, a well-known trademark in exactly this market (business software and ERP). Confusing similarity is judged on sight, sound and the goods and services involved, and here all three are close. Expect an objection, or at least friction with app stores, ad platforms and domain disputes.
- Other "Oboo" marks have existed in consumer electronics, for example a smart-clock product. These are a different class, so the risk is lower, but they still affect domains and search.

Recommended before spending on brand:

1. Run a trademark search (USPTO, EUIPO, WIPO Global Brand Database, plus each target country) in Nice classes 9 (software) and 42 (SaaS).
2. Get a clearance opinion from a trademark attorney.
3. Keep a shortlist of alternatives.

The product name is centralised in `packages/shared/src/brand.ts` (`BRAND`), the logo in `apps/web/src/components/Logo.tsx` and the favicon. Renaming takes about an hour of work.

Also: never describe Oboo as "Odoo-compatible", an "Odoo alternative by Odoo" or anything that implies affiliation. "Inspired by modern ERP suites" is fine.

## 2. Clean-room status

Oboo is written from scratch. It doesn't contain, translate or derive from Odoo source code (LGPL-3 for Community, proprietary for Enterprise), its data files or its UI assets. Keep it that way:

- Contributors must not copy code, schemas, XML views or icons from Odoo or other ERP products.
- Business concepts (quotations, stock moves, double entry) aren't copyrightable. Specific implementations are.
- Keep a third-party license inventory (`npx license-checker --production --summary`) and review it each release. The main dependencies (React, Fastify, Drizzle, Vite, Tailwind, dnd-kit, zod) are MIT or Apache-2.0 licensed, and the homepage fonts (Barlow, Kalam) are under the SIL Open Font License 1.1, but run the inventory to confirm the full tree before release, and re-check before adding anything GPL or AGPL.

## 3. Licensing options for Oboo itself

| Model                                                                   | Pros                                                                         | Cons                                                                                                            |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Proprietary SaaS** (current default)                                  | Simplest. Full control. No code disclosure                                   | No community contributions or self-host market                                                                  |
| **Open core**: core under AGPL-3.0, premium modules proprietary         | Community adoption and trust; AGPL deters SaaS competitors from closed forks | Must keep a clear boundary between core and paid modules; needs a contributor license agreement to dual-license |
| **Source-available** (BSL or FSL, converting to Apache after 2–4 years) | Code visible to customers; competitors can't resell it                       | Not "open source" by OSI definition; some community resistance                                                  |

Whatever you choose, add the `LICENSE` file before the repository becomes public. Until then, all rights are reserved.

## 4. Business model sketch

- **SaaS per user per month,** with a free tier (1–2 users, limited apps) to drive self-serve signups. Example structure:
  - Starter: CRM, Sales, Contacts;
  - Business: plus Inventory, Purchase, Accounting;
  - Scale: plus Manufacturing, POS, API, SSO, priority support.

  The module catalog already models apps, so plan gating is a small step (phase 9: `tenants.plan` plus feature flags per module).

- **Implementation services:** onboarding, data import and custom modules, delivered through the phase 8 customization platform. This is often a large revenue line for ERP vendors.
- **Vertical presets:** the industry presets in the wizard (retail, hospitality and so on) are the seed of vertical packages with tailored defaults, reports and pricing.
- **Self-hosted enterprise licenses** later, if the licensing model allows it.

## 5. Compliance checklist before the first paying customer

- [ ] Terms of service, privacy policy, a data processing agreement (GDPR/UK GDPR) and a sub-processor list
- [ ] Data residency choice (EU or US region), backups in the same jurisdiction
- [ ] Tenant data export (CSV/JSON) and deletion on request
- [ ] Accounting disclaimer until localization is done: "not a substitute for statutory reporting software in <country>"
- [ ] Country tax and e-invoicing requirements researched for each launch market (for example e-invoicing mandates in the EU, India's GST, Saudi Arabia's ZATCA, Pakistan's FBR integration)
- [ ] Payment processor for subscriptions (PCI scope stays with the processor; never store card data)
- [ ] Security items in [SECURITY.md](SECURITY.md) "Gaps to close before selling"
- [ ] Support process, status page, incident communication template
