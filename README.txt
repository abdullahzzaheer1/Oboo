OBOO - Your whole business, in one place
=========================================

Oboo is a web-based business system (ERP) for small companies: CRM, Sales,
Inventory, Purchase, Accounting, Manufacturing, Point of Sale, Employees,
Projects, Helpdesk and a Website builder, in one workspace.

Live demo
---------
Not deployed yet. Run it on your own computer in two commands (below).
Source code: see the GitHub link given with this submission.

How to run
----------
1. Install Node.js 20.19 or newer (22 or 24 LTS recommended).
2. Open this folder in a terminal and run:
       npm install
       npm run dev
3. Open http://localhost:5173 and press "Sign up".
   No database server is needed: development uses embedded PostgreSQL.

Folders
-------
apps/web        front-end (React + Vite)
apps/api        back-end (Node.js + Fastify + PostgreSQL)
packages/shared code used by both (validation, permissions)
docs/           architecture, database, API, security, testing, screenshots

Full details are in README.md. Licence: MIT (see LICENSE).
