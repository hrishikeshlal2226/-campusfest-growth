# Growth Center — CampusFest Sponsorship

**Live URL:** https://campusfest-growth-ruddy.vercel.app &nbsp;|&nbsp; **GitHub:** https://github.com/hrishikeshlal2226/-campusfest-growth

Submission for RISA Labs Growth APM Assignment — Challenge B (Sponsorship Growth).

A full-stack analytics dashboard, campaign management tool, and AI analyst for maximising sponsorship cash collected before CampusFest 2025, Mumbai.

---

## What It Does

| Capability | Description |
|---|---|
| **Measure** | Full sponsorship funnel (prospects → conversations → proposals → signed → cash), campaign KPIs, targets vs actuals, projections |
| **Diagnose** | Bottleneck detection vs 2025 benchmarks, Scale/Change/Stop signals per campaign, warm vs cold split |
| **Decide** | AI analyst answers data-grounded questions, flags assumptions, refuses unanswerable questions |
| **Execute** | Campaign CRUD, pipeline kanban, task board, editable assumptions — all changes persist and instantly update analytics |

---

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router, TypeScript) |
| Database | Neon Postgres (production) · SQLite/better-sqlite3 (local dev) |
| AI | Google Gemini `gemini-3.5-flash-lite` with tool use (13 tools) |
| UI | Tailwind CSS, Recharts |
| Deployment | Vercel (auto-deploy on every git push via GitHub CI/CD) |
| Testing | Custom metrics test suite — 28 ground-truth assertions |

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Set up environment
cp .env.example .env.local   # or create .env.local manually
# Add: GEMINI_API_KEY=your_key_here
# Leave DATABASE_URL blank — app auto-detects SQLite for local dev

# 3. Seed the database
npx tsx scripts/seed.ts

# 4. Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No local Postgres needed — the app falls back to `data/growth.db` (SQLite) when no Postgres URL is set.

---

## Production Deployment (Neon + Vercel)

SQLite files don't persist on Vercel's serverless filesystem. The production app uses **Neon Postgres** via Vercel's native integration.

### Step 1 — Create Neon database via Vercel

1. Vercel dashboard → your project → **Storage** → **Connect Store** → **Neon**
2. Free plan, Washington D.C. region (matches Vercel's `us-east-1` default)
3. Connect to your project — Vercel auto-injects `POSTGRES_URL` and related env vars

### Step 2 — Seed the database

```bash
# Get POSTGRES_URL from Neon console → Connect → Connection string (pooler)
POSTGRES_URL="postgresql://..." npx tsx scripts/seed.ts
```

### Step 3 — Add remaining env vars in Vercel

| Variable | Value |
|---|---|
| `GEMINI_API_KEY` | From [aistudio.google.com](https://aistudio.google.com) |
| `SEED_SECRET` | Any secret string (protects the reset endpoint) |
| `NEXT_PUBLIC_SEED_SECRET` | Same value as above |

### Step 4 — Deploy

```bash
vercel --prod
```

Or push to GitHub — the project has CI/CD configured via GitHub → Vercel auto-deploy.

---

## Reset to Original Data

The **Reset to original data** button (top-right of dashboard) calls `POST /api/seed` with the `x-seed-secret` header. It truncates all tables and re-seeds from `data/seed.json`.

CLI equivalent:
```bash
curl -X POST https://your-url.vercel.app/api/seed \
  -H "x-seed-secret: your-seed-secret"
```

---

## Metric Definitions

All metrics are computed by `lib/metrics.ts` — a single source of truth used by both the UI and the AI chatbot. The chatbot never computes from memory; every number comes from a tool call into these functions.

### Funnel

| Metric | Definition |
|---|---|
| Prospects | Distinct brands with ≥1 interaction |
| Conversations | Distinct brands with a `meeting_held` event |
| Proposals | Opportunities with stage ∈ {proposal_sent, negotiating, partner_confirmed} |
| Signed | Opportunities with `stage = partner_confirmed` |
| Signed cash | Σ `confirmed_value_inr` where stage=partner_confirmed AND support_type=cash |
| Cash collected | Σ `cash_received_inr` — always 0 until manually entered |

### Why "96% warm win rate" ≠ "55% warm conversion"

```
win rate          = signed opps / total warm opps = 24 / 25 = 96%
brand conversion  = signed brands / warm brands touched = 24 / 44 ≈ 55%
```

**Win rate** measures pipeline efficiency once a deal is in the funnel.  
**Brand conversion** measures end-to-end funnel efficiency from first touch.  
They differ because only 25 of 44 warm-touched brands became formal opportunities (57% opp-open rate), and 24 of those 25 closed (96%). Multiplied: 57% × 96% ≈ 55%.

### Projected Cash

```
projected cash = signed cash × collection_rate
              + Σ (open_opp.proposed_value × stage_probability)
```

Stage probabilities (from assumptions table, editable):
- prospecting: 5%
- contacted: 10%
- proposal_sent: 35%
- negotiating warm: 60% / cold: 15%
- collection_rate: 80% base / 90% stretch

All assumptions are editable in the Assumptions page — changing them instantly updates projections and chatbot answers.

### Scale / Change / Stop Signals

Each campaign has custom threshold rules (stored in `campaigns` table). The signal is computed by comparing actual reply rate, meeting rate, and win rate against the campaign's configured thresholds. E.g.:
- **SC02 Warm Introductions**: Scale if ≥5 intros/week and win rate ≥70%
- **SC01 Email**: Change if reply rate 8–14%; Stop if reply rate <8% after 50 sends

---

## Research & Assumptions

### Why Mumbai

Chosen for density of D2C/FMCG brands (target sponsors), active college fest circuit, and existing sponsor networks concentrated in the city's startup ecosystem.

### Sponsor Selection Criteria

1. **Affinity** — brands that activate on college campuses (D2C, edtech, fintech, lifestyle)
2. **Budget cycle** — target brands with Q1 marketing budgets available
3. **Network distance** — warm intros via alumni/faculty prioritised (5× higher close rate)
4. **Deal size fit** — target ₹50k–₹2L per deal (aligned with festival deliverables)

### Funnel Assumptions (base scenario)

| Assumption | Value | Source |
|---|---|---|
| Qualified brands goal | 55 | Historical 2025 data |
| Confirmed partnerships goal | 28 | Historical 2025 data |
| Cash target (base) | ₹19.3L | Historical 2025 data |
| Cash target (stretch) | ₹44.0L | Modelled from pipeline |
| Collection rate (base) | 80% | Conservative: some invoices delayed |
| Collection rate (stretch) | 90% | Optimistic: pre-festival urgency |
| Avg cash deal (base) | ₹1.0L | From 2025 actual signed deals |
| Warm meeting rate | 80% | From 2025 intro-to-meeting conversion |
| Warm win rate | 90% | Based on 24/25 historical close rate |
| Cold win rate | 5% | Based on 0/33 historical (conservative upside) |

### Prioritisation Framework

Ideas ranked by **Weighted Scoring**: Impact × Confidence × Effort⁻¹, with tie-breaking by time-to-first-result.

| Rank | Campaign | Segment | Rationale |
|---|---|---|---|
| 1 | Warm Partner Introductions (SC02) | Warm | Highest win rate (96%), lowest CAC, fastest close |
| 2 | Partner Interest Form (SC04) | Warm | 100% close rate from inbound-warm leads |
| 3 | Creator Network Referrals (SC05) | Warm | 100% close rate; referral credibility |
| 4 | Brand Leader LinkedIn (SC03) | Cold | 10+ meetings held; pipeline building |
| 5 | Past Conversation Revival (SC06) | Cold | Lowest-cost reactivation with existing relationships |
| — | Brand Discovery Email (SC01) | Cold | Deprioritised: 7.7% meeting rate vs 8% threshold |

---

## Tools Used

| Tool | Purpose | Plan |
|---|---|---|
| Next.js 14 | Full-stack framework | Free / Open Source |
| Neon Postgres | Production database | Free tier |
| Vercel | Hosting + CI/CD | Hobby (free) |
| Google Gemini API | AI analyst | Free tier (`gemini-3.5-flash-lite`) |
| Recharts | Charts | Open Source |
| Tailwind CSS | Styling | Open Source |
| better-sqlite3 | Local dev database | Open Source |
| Claude Code (Anthropic) | Development assistant | Used for coding |

---

## AI Chatbot Design

**Architecture:** Gemini with tool use — the LLM orchestrates tool calls into deterministic Python-style functions that query the live database. It never computes metrics from memory.

**13 tools:**
- `get_funnel` — funnel counts and conversion rates
- `get_campaign_metrics` — per-campaign KPIs with signals
- `list_opportunities` — filtered opportunity list
- `get_targets_and_gap` — targets vs actuals gap
- `project_cash` — assumption-based cash projection
- `get_warm_cold_split` — warm vs cold channel breakdown
- `get_bottleneck` — weakest funnel stage vs benchmark
- `get_qualification_breakdown` — brand qualification counts
- `get_assumptions` — all editable projection assumptions
- `calculate` — safe arithmetic evaluator
- `list_tasks` — filtered task list
- `propose_task` — creates a pending action (not committed until user confirms)
- `propose_update` — proposes an opportunity stage/value change (pending until confirmed)
- `compare` — metric comparison across campaigns

**What the chatbot can answer:**
- Pipeline status, gaps, projections
- Campaign performance and Scale/Change/Stop signals
- Bottleneck identification
- Warm vs cold strategy comparison
- Assumption-based scenario modelling
- Task creation and opportunity stage changes (with user confirmation)

**What it explicitly refuses:**
- Cash actually collected (no receipts data entered)
- Price elasticity or causal attribution
- ROI of sponsor activations
- Any brand or city not in the database

---

## Known Limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| No live sponsor data integration | App uses simulated 2025 seed data | Seed is realistic and matches BUILD_SPEC ground truth |
| `cash_received_inr` always 0 | Cash collected KPI is always ₹0 | Documented; chatbot explicitly flags this |
| Gemini `gemini-3.5-flash-lite` rate limits | Chat may slow under heavy load | Lightweight model chosen for free tier; abuse prevention in place |
| No auth/multi-user support | Anyone with the URL can view data | Seed reset is protected with `SEED_SECRET` header |
| Weekly trend uses `occurred_at` as text | Timezone handling varies by entry | SQLite fallback uses strftime; Postgres uses proper timestamptz cast |
| Opportunity history "as of" uses `created_at` | History is append-only; correct for new edits | Historical records from seed have fixed timestamps |

---

## Running Tests

```bash
# Requires POSTGRES_URL or DATABASE_URL to be set
POSTGRES_URL="postgresql://..." npm test
```

28 ground-truth assertions covering funnel counts, qualification breakdown, warm/cold split, per-campaign metrics, and outreach volumes. All pass against the seeded Neon database.

---

## Project Structure

```
app/
  api/            # Next.js API routes (all async, Postgres + SQLite compatible)
  page.tsx        # Dashboard (funnel, KPIs, weekly trend, campaign table)
  campaigns/      # Campaign CRUD with threshold editing
  pipeline/       # Kanban + table view, inline deal editing
  tasks/          # Task board with AI badge and overdue highlighting
  assumptions/    # Editable assumptions — changes update projections instantly
components/
  Shell.tsx       # Layout with docked AI chat panel on every page
  ChatPanel.tsx   # AI analyst: tool calls, evidence labels, confirm/reject cards
lib/
  db.ts           # Universal async DB adapter (auto-detects Postgres vs SQLite)
  metrics.ts      # Single source of truth for all KPI computations
  chat-tools.ts   # 13 deterministic tool implementations for the AI
scripts/
  seed.ts         # Seeds both SQLite and Postgres from seed.json
  schema.sql      # SQLite schema
  schema-postgres.sql  # Postgres schema
  test-metrics.ts # 28 ground-truth metric validation tests
data/
  seed.json       # Source of truth — do not edit
```
