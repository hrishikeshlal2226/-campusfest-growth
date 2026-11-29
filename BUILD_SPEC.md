# BUILD_SPEC — Growth Center (CampusFest Sponsorship)

This document describes the application exactly as built. Numbers come from `scripts/test-metrics.ts` and the seeded Neon database; definitions come from `lib/metrics.ts`.

---

## 1. Stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router, TypeScript) | 16.4.6 |
| Runtime | React | 19.3.0 |
| Styling | Tailwind CSS v4 (CSS-first, `@theme` in globals.css) | 4.3.3 |
| Charts | Recharts | 3.11.2 |
| Icons | lucide-react | ^1.83.0 |
| AI | Google Gemini `gemini-2.5-flash-lite` via `@google/generative-ai` | ^0.24.1 |
| DB (production) | Neon Postgres, pooler connection via `POSTGRES_URL` | pg ^8.23.1 |
| DB (local dev) | SQLite via better-sqlite3 (auto-fallback when no Postgres URL) | ^13.2.0 |
| Validation | Zod | ^4.6.7 |
| Hosting | Vercel (auto-deploy on `git push origin main`) | — |
| CI/CD | GitHub → Vercel native integration | — |

---

## 2. Database Schema (13 tables)

All DDL is in `scripts/schema-postgres.sql` (Postgres) and `scripts/schema.sql` (SQLite). Tables:

| Table | Purpose |
|---|---|
| `team` | 4 team members (T01–T05) |
| `campaigns` | 6 campaigns (SC01–SC06) with scale/change/stop threshold rules |
| `brands` | Sponsor brands with qualification status |
| `contacts` | Brand contacts (name, job title) |
| `interactions` | Outreach events: `outreach_sent`, `delivered`, `replied`, `opt_out`, `meeting_held` |
| `opportunities` | Deals with stage, support_type (cash/in_kind), proposed and confirmed values |
| `opportunity_history` | Append-only stage/value history per opportunity |
| `targets` | Cash targets and goals per scenario (base/stretch) |
| `tasks` | Action items (user-created or AI-proposed) |
| `assumptions` | Editable projection parameters (27 keys) keyed by string |
| `chat_messages` | AI conversation history |
| `pending_actions` | AI-proposed changes awaiting user confirm/reject |
| `qualification_history` | Brand qualification status changes over time |

---

## 3. Ground-Truth Numbers (from seeded database)

These are the values the application must return and that `scripts/test-metrics.ts` asserts:

| Metric | Value | Source field |
|---|---|---|
| Total brands | **180** | `brands` table |
| Total contacts | **270** | `contacts` table |
| Total interactions | **950** | `interactions` table (deduped) |
| Total opportunities | **58** | `opportunities` table |
| Signed deals (partner_confirmed) | **24** | `stage = 'partner_confirmed'` |
| Cash-type signed deals | **20** | `stage = 'partner_confirmed' AND support_type = 'cash'` |
| In-kind signed deals | **4** | `stage = 'partner_confirmed' AND support_type = 'in_kind'` |
| Signed cash value | **₹20,00,000** | `SUM(confirmed_value_inr)` where cash + confirmed |
| Signed in-kind value | **₹2,40,000** | `SUM(confirmed_value_inr)` where in-kind + confirmed |
| Total signed value | **₹22,40,000** | Cash + in-kind |
| Cold deals signed | **0** | No opportunity from SC01/SC03/SC06 reached `partner_confirmed` |
| Qualified brands | **60** | `qualification_status = 'qualified'` |
| Engaged brands | **28** | `qualification_status = 'engaged'` |
| Dormant brands | **63** | `qualification_status = 'dormant'` |
| Unqualified brands | **21** | `qualification_status = 'unqualified'` |
| Unreviewed brands | **8** | `qualification_status = 'unreviewed'` |

### Per-campaign ground truth

| Campaign | ID | Segment | Opps | Signed | Signed value | Outreach sends |
|---|---|---|---|---|---|---|
| Brand Discovery Email | SC01 | cold | — | 0 | ₹0 | ~224 |
| Warm Partner Introductions | SC02 | warm | 9 | 8 | ~₹7,85,000 | — |
| Brand Leader LinkedIn | SC03 | cold | — | 0 | ₹0 | ~54 |
| Partner Interest Form | SC04 | warm | 7 | 7 | ~₹6,70,000 | — |
| Creator Network Referrals | SC05 | warm | 9 | 9 | ~₹7,85,000 | — |
| Past Conversation Revival | SC06 | cold | — | 0 | ₹0 | ~44 |

---

## 4. API Routes

Base path: `/api/`

| Route | Methods | Description |
|---|---|---|
| `/api/metrics?type=` | GET | 10 metric types: `kpis`, `funnel`, `campaigns`, `projection`, `split`, `bottleneck`, `qualification`, `targets`, `assumptions`, `weekly` |
| `/api/chat` | POST | AI analyst — Gemini with 13 tools, streaming tool-use loop |
| `/api/seed` | POST | Reset and re-seed database (requires `x-seed-secret` header) |
| `/api/brands` | GET, POST | List all brands / create brand |
| `/api/campaigns` | GET, POST | List campaigns / create campaign |
| `/api/campaigns/[id]` | GET, PATCH, DELETE | Get / update / delete campaign |
| `/api/opportunities` | GET, POST | List pipeline / create opportunity |
| `/api/opportunities/[id]` | GET, PATCH, DELETE | Get / update / delete opportunity (404 if missing) |
| `/api/tasks` | GET, POST | List tasks / create task |
| `/api/tasks/[id]` | PATCH, DELETE | Update / delete task (404 if missing) |
| `/api/actions` | GET, POST | List pending AI actions / create pending action |
| `/api/actions/[id]` | POST | Confirm or reject a pending AI action |
| `/api/assumptions` | GET, PATCH | Read / update projection assumptions |
| `/api/team` | GET | List team members |

---

## 5. Pages (5 routes)

| Route | File | What it shows |
|---|---|---|
| `/` | `app/page.tsx` | Dashboard: KPI strip, pipeline funnel, brand qualification, warm/cold split, campaign performance table, cash projection chart, weekly activity trend |
| `/campaigns` | `app/campaigns/page.tsx` | Campaign CRUD — name, channel, segment, budget, owner, threshold rules (scale/change/stop) |
| `/pipeline` | `app/pipeline/page.tsx` | Opportunity kanban (by stage) + table view, inline stage/value editing |
| `/tasks` | `app/tasks/page.tsx` | Task board (todo/doing/done), AI-badge for AI-created tasks, overdue highlighting |
| `/assumptions` | `app/assumptions/page.tsx` | Editable projection assumptions — changes update projections instantly |

---

## 6. AI Chatbot (13 tools)

The chatbot uses Google Gemini with tool use. The LLM calls deterministic functions in `lib/chat-tools.ts` → `lib/metrics.ts`; it never computes metrics from memory.

| Tool | What it does |
|---|---|
| `get_funnel` | Funnel counts + conversion rates (supports `as_of` date) |
| `get_campaign_metrics` | Per-campaign KPIs + Scale/Change/Stop signal |
| `list_opportunities` | Filtered opportunity list |
| `get_targets_and_gap` | Targets vs actuals gap |
| `project_cash` | Assumption-based cash projection (base or stretch) |
| `get_warm_cold_split` | Warm vs cold channel breakdown |
| `get_bottleneck` | Weakest funnel conversion vs 2025 benchmark |
| `get_qualification_breakdown` | Brand qualification counts |
| `get_assumptions` | All 27 editable assumption values |
| `calculate` | Safe arithmetic evaluator |
| `list_tasks` | Filtered task list |
| `propose_task` | Creates a pending task (requires user confirm) |
| `propose_update` | Proposes opportunity stage/value change (requires user confirm) |

**Chatbot rules (enforced by system prompt):**
- Every claim must cite a tool result. No figures from memory.
- Refuses questions it cannot answer from the database (ROI, attribution, brands not in DB).
- `cash_received_inr` is always 0 (no payment receipts entered); chatbot explicitly flags this.
- Pending actions (propose_task, propose_update) are not committed until the user clicks Confirm.

---

## 7. Metric Definitions

All computed in `lib/metrics.ts` — single source of truth for both UI and chatbot.

**Funnel:**
- Prospects = distinct brands with ≥ 1 interaction
- Conversations = distinct brands with a `meeting_held` event
- Proposals = opportunities with stage ∈ {proposal_sent, negotiating, partner_confirmed}
- Signed = opportunities with `stage = 'partner_confirmed'`

**Win rate vs brand conversion rate:**
```
win_rate             = signed_opps / total_opps_in_segment
brand_conversion_rate = signed_brands / brands_touched_in_segment
```
They differ because not every brand touched becomes a formal opportunity.

**Projected cash:**
```
projected = (signed_cash × collection_rate)
           + Σ (open_opp.proposed_value × stage_probability)
```
Stage probabilities and collection rate come from the `assumptions` table and are user-editable.

**Scale / Change / Stop signals:**
Each campaign has threshold rules stored in `campaigns.scale_rule`, `change_rule`, `stop_rule`. Signal is computed in `evaluateSignal()` in `lib/metrics.ts` by comparing actual reply rate, meeting rate, and win rate against campaign-specific thresholds.

---

## 8. Design System

Theme: Liquid Obsidian — defined as CSS variables in `app/globals.css` via Tailwind v4 `@theme`.

Key tokens: `obsidian` (#171B1A), `forest` (#263A31), `champagne` (#C5AE7C), `ivory` (#F4F0E8), `stone` (#E6E0D5).

Glass layers: `.glass`, `.glass-strong`, `.glass-bar`, `.glass-dark`, `.glass-edge` — used for top bar, modals, AI panel, toasts, mobile drawer.

UI primitives in `components/ui.tsx`: Button, Card, CardHeader, PageHeader, Badge, Input, Select, Textarea, Segmented, Progress, Skeleton, EmptyState, ErrorBanner, Modal, useConfirm, Toaster.

Frontend utilities in `components/client.ts`: `api()`, `useLoader()`, `fmtINR()`, `pct()`, toast/event bus.

---

## 9. Local Development

```bash
npm install
# No env vars needed — app uses SQLite at data/growth.db automatically
npx tsx scripts/seed.ts   # seeds SQLite
npm run dev               # localhost:3000
npm test                  # 28 ground-truth assertions (requires DB)
npx tsc --noEmit          # type check (should be 0 errors)
```

For production Postgres: set `POSTGRES_URL` and `GEMINI_API_KEY` in `.env.local`.
