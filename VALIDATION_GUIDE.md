# VALIDATION_GUIDE — Verifying Ground-Truth Numbers

This guide shows how to verify every key figure in the app against the source Excel files in `../Datasets/` and against the live database.

---

## Source Files

| File | What it contains |
|---|---|
| `../Datasets/Sponsor Dataset.xlsx` | All brands, contacts, interactions, opportunities — the primary source |
| `../Datasets/Attendee Dataset.xlsx` | Attendee data — not used in sponsorship metrics |

All numbers below can be verified by filtering the **Sponsor Dataset.xlsx**.

---

## 1. Total Brands = 180

**In Excel:** Count unique values in the `brand_id` column (or `brand_name`) of the Brands sheet (or the brand column in the Interactions sheet).

**In the app:** Dashboard → Brand qualification card → total shown in description ("180 brands in the database").

**In DB:**
```sql
SELECT COUNT(*) FROM brands;
-- Expected: 180
```

---

## 2. Total Contacts = 270

**In Excel:** Count rows in the Contacts sheet (or the `contact_id` column, deduplicated).

**In DB:**
```sql
SELECT COUNT(*) FROM contacts;
-- Expected: 270
```

---

## 3. Total Interactions = 950

**In Excel:** Count rows in the Interactions sheet, deduplicated on `interaction_id`.

**In DB:**
```sql
SELECT COUNT(*) FROM interactions;
-- Expected: 950
```

---

## 4. Total Opportunities = 58

**In Excel:** Count rows in the Opportunities sheet.

**In DB:**
```sql
SELECT COUNT(*) FROM opportunities;
-- Expected: 58
```

---

## 5. Signed Deals = 24 (all warm)

**In Excel:** Filter the Opportunities sheet to `stage = partner_confirmed`. Count rows. All 24 should be from warm campaigns (SC02, SC04, SC05).

**In DB:**
```sql
SELECT COUNT(*) FROM opportunities WHERE stage = 'partner_confirmed';
-- Expected: 24

SELECT COUNT(*) FROM opportunities o
JOIN campaigns c ON o.campaign_id = c.id
WHERE o.stage = 'partner_confirmed' AND c.segment = 'cold';
-- Expected: 0  (no cold deals signed)
```

**In the app:** Dashboard → Deals signed KPI card shows 24. Campaign table shows SC01/SC03/SC06 with 0 signed.

---

## 6. Signed Cash = ₹20,00,000 (20 cash deals)

**In Excel:** Filter Opportunities to `stage = partner_confirmed` AND `support_type = cash`. Sum the `confirmed_value_inr` column.

**In DB:**
```sql
SELECT COUNT(*), SUM(confirmed_value_inr) FROM opportunities
WHERE stage = 'partner_confirmed' AND support_type = 'cash';
-- Expected: 20 rows, sum = 2000000
```

**In the app:** Dashboard → Signed Cash hero card shows ₹20.0L.

---

## 7. Signed In-Kind = ₹2,40,000 (4 in-kind deals)

**In Excel:** Filter Opportunities to `stage = partner_confirmed` AND `support_type = in_kind`. Sum `confirmed_value_inr`.

**In DB:**
```sql
SELECT COUNT(*), SUM(confirmed_value_inr) FROM opportunities
WHERE stage = 'partner_confirmed' AND support_type = 'in_kind';
-- Expected: 4 rows, sum = 240000
```

**In the app:** Dashboard → Signed Cash card shows "+₹2.4L in-kind".

---

## 8. Total Signed Value = ₹22,40,000

₹20,00,000 (cash) + ₹2,40,000 (in-kind) = ₹22,40,000.

**In DB:**
```sql
SELECT SUM(confirmed_value_inr) FROM opportunities
WHERE stage = 'partner_confirmed';
-- Expected: 2240000
```

---

## 9. Brand Qualification Breakdown

**In Excel:** Filter the Brands sheet by `qualification_status`. Count per status.

| Status | Expected count |
|---|---|
| qualified | 60 |
| engaged | 28 |
| dormant | 63 |
| unqualified | 21 |
| unreviewed | 8 |
| **Total** | **180** |

**In DB:**
```sql
SELECT qualification_status, COUNT(*) FROM brands GROUP BY qualification_status;
```

**In the app:** Dashboard → Brand qualification card shows bars for each status.

---

## 10. Per-Campaign Verification

**In Excel:** Filter the Interactions sheet by `sponsor_campaign_id` for each campaign, then count event types. Filter Opportunities by `sponsor_campaign_id` and count/sum.

| Campaign | ID | Outreach sends | Opps | Signed | Signed value |
|---|---|---|---|---|---|
| Brand Discovery Email | SC01 | ~224 | — | 0 | ₹0 |
| Warm Partner Introductions | SC02 | — | 9 | 8 | ~₹7,85,000 |
| Brand Leader LinkedIn | SC03 | ~54 | — | 0 | ₹0 |
| Partner Interest Form | SC04 | — | 7 | 7 | ~₹6,70,000 |
| Creator Network Referrals | SC05 | — | 9 | 9 | ~₹7,85,000 |
| Past Conversation Revival | SC06 | ~44 | — | 0 | ₹0 |

**In DB (example for SC02):**
```sql
SELECT COUNT(*) FROM opportunities WHERE campaign_id = 'SC02';
-- Expected: 9

SELECT COUNT(*), SUM(confirmed_value_inr) FROM opportunities
WHERE campaign_id = 'SC02' AND stage = 'partner_confirmed';
-- Expected: 8 rows, sum ≈ 785000

SELECT COUNT(*) FROM interactions
WHERE campaign_id = 'SC01' AND event_type = 'outreach_sent';
-- Expected: ~224
```

**In the app:** Dashboard → Campaign performance table shows all these figures per row.

---

## 11. Running the Automated Test Suite

The test file `scripts/test-metrics.ts` asserts all of the above programmatically:

```bash
# Against Neon (production data):
POSTGRES_URL="postgresql://..." npm test

# Against local SQLite (after seeding):
npx tsx scripts/seed.ts
npm test
```

Expected output: **28 passed, 0 failed out of 28 tests**.

Each test maps to a specific row in this guide. If a test fails, the assertion error shows the actual DB value vs the expected value from BUILD_SPEC.md.

---

## 12. Verifying Projections

Projections are assumption-based and computed in `lib/metrics.ts → projectCash()`.

Formula:
```
projected_cash = signed_cash × collection_rate
               + Σ (open_opp.proposed_value_inr × stage_probability)
```

To verify:
1. Go to **Assumptions** page in the app — see all 27 parameters.
2. The base projection uses `collection_rate_base = 0.80` and stage probabilities ranging from 0.05 (prospecting) to 0.60 (negotiating warm).
3. Change an assumption and confirm the Dashboard projection updates within one refresh.

**In DB:**
```sql
SELECT key, value FROM assumptions ORDER BY key;
```

---

## 13. Verifying the Reset Button

The **Reset to original** button on the Dashboard calls `POST /api/seed` with the `x-seed-secret` header. It truncates all tables and re-inserts data from the bundled `data/seed.json` (which is a snapshot of the original seeded state).

After reset, all 28 tests should pass again and all numbers above should match.
