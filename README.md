# Growth Center — CampusFest Sponsorship

Full-stack sponsorship pipeline tracker with an AI analyst copilot.

## Stack

- **Framework**: Next.js 14 (App Router, TypeScript)
- **Database**: SQLite (local dev, via better-sqlite3) or Supabase Postgres (production)
- **AI**: Google Gemini (`gemini-3.5-flash-lite`) with tool use
- **UI**: Tailwind CSS, Recharts

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Copy env template and add your Gemini key
cp .env.example .env.local
# Edit .env.local — set GEMINI_API_KEY (leave DATABASE_URL blank for SQLite)

# 3. Seed the database from seed.json
npx tsx scripts/seed.ts

# 4. Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

No local Postgres needed — the app auto-detects that `DATABASE_URL` is unset and uses `data/growth.db` (SQLite).

---

## Supabase + Vercel Deployment

SQLite files don't persist on Vercel's serverless filesystem. Follow these steps to wire up Supabase Postgres.

### Step 1 — Create a Supabase project

1. Go to [supabase.com](https://supabase.com) → New project (free tier is enough).
2. Choose a region close to your Vercel deployment region.
3. Wait for the project to initialise (~1 minute).

### Step 2 — Run the schema SQL

1. In the Supabase dashboard: **SQL Editor** → **New query**.
2. Paste the entire contents of `scripts/schema-postgres.sql` and click **Run**.
3. All 12 tables are created with Postgres-compatible types and constraints.

### Step 3 — Seed the data

You can seed from your local machine:

```bash
# Get the connection string: Supabase dashboard →
# Project Settings → Database → Connection string → URI
# Use port 5432 (direct) for seeding; port 6543 (pooler) for the running app.

DATABASE_URL="postgresql://postgres:[password]@db.[ref].supabase.co:5432/postgres" \
  npx tsx scripts/seed.ts
```

The seed script detects the Postgres URL and uses `ON CONFLICT DO NOTHING` inserts, so it is safe to re-run.

### Step 4 — Copy the keys

From the Supabase dashboard → **Project Settings → Database → Connection string**:

| Variable | Where to find it | Example |
|---|---|---|
| `DATABASE_URL` | URI tab, **port 6543** (Transaction pooler, for serverless) | `postgresql://postgres.[ref]:[pw]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres` |
| `GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com) | `AQ.xxxx...` |

Add both to:
- **Local**: `.env.local`
- **Vercel**: Project Settings → Environment Variables (add for Production + Preview)

### Step 5 — Deploy

```bash
vercel --prod
```

The app will use Postgres automatically because `DATABASE_URL` starts with `postgresql://`.

---

## Reset to Original Data

The **Reset to original data** button in the UI calls `POST /api/seed`, which:
- On SQLite: deletes `data/growth.db` and re-seeds from `seed.json`
- On Postgres: truncates all tables and re-seeds from `seed.json`

You can also trigger it via CLI:
```bash
curl -X POST http://localhost:3000/api/seed
```

---

## Metric Definitions

### "96% warm win rate" (Opportunity Win Rate)

```
warm win rate = signed warm deals / warm opportunities opened
             = 24 / 25 = 96%
```

Denominator: **opportunities** — records in the `opportunities` table whose originating campaign has `segment = 'warm'`. An opportunity is opened when any qualified interaction progresses to a formal proposal or pitch.

This measures how well the team converts a live deal into a signed contract, once it is already in the pipeline. It answers: *"Given we have an opp, how likely are we to close it?"*

### "55% warm conversion" (Brand-Level Engagement-to-Signed Rate)

```
warm brand conversion = brands signed via warm channels / brands engaged via warm channels
                      = 24 / ~44 ≈ 55%
```

Denominator: **brands touched by warm campaigns** — distinct brand IDs with at least one interaction in a warm campaign (SC02, SC04, SC05). A brand may have interactions but no opportunity.

This measures funnel efficiency at the brand level, before any opportunity exists. It answers: *"Of every brand we touched in a warm channel, how many did we ultimately sign?"*

### Why they differ

| Metric | Numerator | Denominator | What it measures |
|---|---|---|---|
| Win rate (96%) | 24 signed | 25 warm opps | Efficiency **inside** the pipeline |
| Brand conversion (~55%) | 24 signed | ~44 warm brands touched | Efficiency **from first touch** to signed |

The gap (96% vs 55%) reflects the warm-channel qualification funnel: not every brand that receives a warm intro becomes a formal opportunity. Roughly 25 of the 44 warm-touched brands entered the pipeline as opportunities — a 57% opp-open rate. Among those 25 opps, 24 closed (96%). Multiplied: 57% × 96% ≈ 55%, which matches the brand-level rate.

---

## Ground Truth (seed data)

From `BUILD_SPEC.md` — verified against `data/seed.json` after every reseed:

| Metric | Value |
|---|---|
| Brands | 180 |
| Contacts | 270 |
| Interactions (deduplicated) | 950 |
| Opportunities | 58 |
| Signed (partner_confirmed) | 24 |
| Signed cash value | ₹20,00,000 (20 cash deals) |
| Signed in-kind value | ₹2,40,000 (4 deals) |
| Total signed | ₹22,40,000 |
| Warm win rate | 24/25 = 96% |
| Cold win rate | 0/33 = 0% |
| Qualified brands | 60 / goal 55 |
| Cash target (base) | ₹19,30,000 |
| Cash target (stretch) | ₹44,00,000 |

---

## Project Structure

```
app/
  api/            # Next.js API routes (all async, Postgres + SQLite compatible)
  page.tsx        # Dashboard
  campaigns/      # Campaign CRUD
  pipeline/       # Kanban / deal editor
  tasks/          # Task board
  assumptions/    # Editable assumptions table
lib/
  db.ts           # Universal async DB adapter (SQLite ↔ Postgres auto-detect)
  metrics.ts      # Single source of truth for all KPI computations
  chat-tools.ts   # Deterministic tool implementations for the AI
scripts/
  seed.ts         # Seeds both SQLite and Postgres from seed.json
  schema.sql      # SQLite schema (used by seed.ts for local dev)
  schema-postgres.sql  # Postgres schema (paste into Supabase SQL editor)
data/
  seed.json       # Source of truth — do not edit
  growth.db       # SQLite file (local dev only, gitignored)
```
