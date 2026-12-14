<div align="center">

<img src="frontend/public/favicon.svg" width="84" height="84" alt="Shelter OS logo" />

# Shelter OS

**A role-aware shelter-management console — Super Admin, Shelter Admin, Employee, and Customer, one UI.**

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=500&size=20&pause=1200&color=16A085&center=true&vCenter=true&width=680&lines=Animal+registry%2C+intake%2C+rescue%2C+adoption%2C+foster;Donations%2C+inventory%2C+reports%2C+messaging;One+sidebar+per+role%2C+built+on+real+mock+data;No+backend+to+run+%E2%80%94+clone+it+and+it+just+works" alt="What Shelter OS does, animated" />

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js&logoColor=white)](frontend/package.json)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)](frontend/package.json)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-16A085?style=flat-square&logo=tailwindcss&logoColor=white)](frontend/package.json)
[![Deploy](https://img.shields.io/badge/deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](#deploy-to-vercel)

</div>

---

### Contents

[Why](#why) · [What it does](#what-it-does) · [Roles & sign-in](#roles--sign-in) ·
[Stack](#stack) · [Run it locally](#run-it-locally) · [Folder map](#folder-map) ·
[Deploy to Vercel](#deploy-to-vercel) · [Scope & limitations](#scope--limitations)

## Why

Shelter-management platforms have very different jobs depending on who's looking at them — a
SaaS operator onboarding new shelters, a shelter admin running day-to-day intake and adoptions,
an employee working their assigned cases, an adopter browsing pets. Most admin templates give
everyone the same sidebar and hide the rest behind permission checks. Shelter OS instead builds
the navigation, dashboard, and available actions **around each role from the ground up** — a
Super Admin never sees shelter-operational clutter, an employee never sees SaaS billing controls.
It's a complete front-end design system and page set, running entirely on mock data so the whole
product can be explored with nothing to install but Node.

## What it does

| Area | What's in it |
| --- | --- |
| **Animals** | Pet registry (grid + table views), intake, discharge, per-pet medical history |
| **Rescue & Lost/Found** | Submit and track rescue reports, report/search lost & found pets |
| **Adoption & Foster** | Browse pets, submit and track adoption applications, foster placements |
| **People** | Employee roster, assignments, shelter-admin-managed onboarding |
| **Money** | Donations & finance ledger, recording new donations, shelter reports |
| **Operations** | Inventory tracking, analytics dashboards, an audit log |
| **Comms** | Threaded messaging, a live notification center, an interactive shelter map |
| **SaaS ops (Super Admin)** | Platform-wide user list, onboarding new shelters, creating shelter-admin accounts |

Every page is driven by realistic mock datasets in `frontend/src/lib/mock-data/` — not
placeholder Lorem Ipsum — so lists, filters, badges, and empty states all behave like a real app.

## Roles & sign-in

There's no backend, so auth is a **mock magic-login**: type one of these four words into the
sign-in form's email field (no password needed) and you're dropped straight into that role's
dashboard, with a sidebar scoped to only what that role can do.

| Type this | Role | Lands on | Sees |
| --- | --- | --- | --- |
| `super-admin` | Super Admin | `/dashboard` | Platform users, shelter onboarding, shelter-admin creation only — the SaaS operator view |
| `shelter-admin` | Shelter Admin | `/shelter/dashboard` | Full shelter operations: animals, people, care, money, comms |
| `employee` | Employee | `/employees/assignments` | Assigned cases, pet registry, rescues, map, messages |
| `customer` | Customer | `/pets` | Browse/adopt, own pets, applications, lost & found, messages |

The chosen role persists in `localStorage` for the session — refresh and you're still signed in
as that role; log out to try another.

## Stack

| Part | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 |
| Styling | Tailwind CSS v4 (CSS-first `@theme` config, no `tailwind.config.js`) |
| Components | Radix UI primitives in a shadcn-style `components/ui/` layer |
| Icons | lucide-react |
| Motion | GSAP + `@gsap/react`, anime.js v4 |
| Forms | react-hook-form + zod |
| Tables | TanStack Table v9 |
| Charts | Recharts |
| Maps | Leaflet / react-leaflet |
| Command palette / toasts | cmdk, sonner |
| Data | Static mock modules — no database, no API calls |
| Hosting | Vercel |

## Run it locally

For development and delivery, see the [implementation plan](docs/IMPLEMENTATION_PLAN.md),
[delivery runbook](docs/DELIVERY_HARNESS.md), and [agent instructions](AGENTS.md).

```bash
git clone https://github.com/Abdullah-SE-bit/shelter-os.git
cd shelter-os/frontend
npm install
npm run dev              # http://localhost:3000
```

That's it — no `.env`, no database, no second process to run. Use the Node version in [`.node-version`](.node-version).

```bash
npm run build             # production build
npm run start              # serve the production build
npm run lint                # ESLint
```

### Local workspace setup

The demo still starts without a database. To work on the workspace foundation, start Docker and run these commands from the repository root.

```bash
npx --yes supabase@3.6.0 start
npx --yes supabase@3.6.0 test db
```

Copy [`frontend/.env.example`](frontend/.env.example) to `frontend/.env.local`, select `workspace` mode, and use the local API URL (`http://127.0.0.1:55321`) and publishable key from `supabase status`. The health endpoint at `/api/health` reports whether the workspace configuration is valid. Workspace pages stay closed until they have real identity and access checks.

## Folder map

<details>
<summary>Expand</summary>

```
frontend/
├─ src/app/            every route — pets, adoption, rescue, foster, lost-found,
│                       medical, finance, inventory, reports, messages, notifications,
│                       maps, admin/, shelter/, audit, auth pages
├─ src/app-shell/       AppShell, Sidebar, Navbar, CommandPalette, navConfig.js
│                       (single source of truth for role-based navigation)
├─ src/components/ui/   shadcn-style primitives (button, card, dialog, table, …)
├─ src/components/      composed patterns + business components (Modal, PhoneInput,
│                       MapLocationPicker, Pagination, TermsConsent, …)
├─ src/context/          AuthContext.jsx — the mock role-based auth described above
├─ src/lib/mock-data/    every dataset the app renders (pets, users, finance, …)
└─ src/styles/           tokens.css (design tokens) + globals.css (Tailwind theme bridge)
```

</details>

## Deploy to Vercel

1. Push this repo to GitHub (already done if you're reading this from there).
2. In Vercel, **Add New Project** → import `shelter-os`.
3. Set **Root Directory** to `frontend` — the Next.js app lives in a subfolder, not the repo root.
4. Leave build/output/install commands on their defaults (Vercel auto-detects Next.js).
5. No environment variables are needed — it's a static mock frontend.
6. Click **Deploy**.

## Scope & limitations

This is a **UI/UX playground, not a production system**: everything is mock data held in
memory and `localStorage`, nothing persists across a hard refresh of the dataset, and there is
no real authentication, database, or API behind it. It exists to demonstrate the full
role-aware design system and page set end to end.
