import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';
import seedData from '@/data/seed.json';

type SeedRow = Record<string, unknown>;

function getDbUrl() {
  return process.env.POSTGRES_URL || process.env.DATABASE_URL || '';
}

function isPostgres(url: string) {
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

async function batch(
  client: import('pg').PoolClient,
  table: string,
  cols: string[],
  rows: unknown[][],
  conflict = 'ON CONFLICT DO NOTHING',
  chunk = 100,
) {
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk);
    const ph = slice.map((_, ri) => `(${cols.map((__, ci) => `$${ri * cols.length + ci + 1}`).join(',')})`).join(',');
    await client.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES ${ph} ${conflict}`, slice.flat());
  }
}

async function seedPostgres() {
  const url = getDbUrl();
  const pool = new Pool({ connectionString: url, ssl: url.includes('localhost') ? false : { rejectUnauthorized: false } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Wipe in reverse-dependency order
    await client.query(`
      TRUNCATE TABLE chat_messages, pending_actions, tasks, qualification_history,
        opportunity_history, opportunities, interactions, contacts,
        brands, campaigns, targets, assumptions, team RESTART IDENTITY CASCADE
    `);

    // Team
    await batch(client, 'team', ['id', 'name'], [
      ['T01', 'Riya Kapoor'], ['T02', 'Kabir Shah'],
      ['T03', 'Meera Iyer'], ['T05', 'Nisha Rao'],
    ]);

    // Campaigns — map raw DB rows back to insert shape
    const campaignRows = (seedData.campaigns as SeedRow[]).map(c => [
      c.id, c.name, c.channel, c.segment, c.owner_id, c.objective,
      c.budget_inr, c.planned_start, c.planned_end, c.status,
      c.idea_rank ?? null, c.scale_rule, c.change_rule, c.stop_rule, c.created_at,
    ]);
    await batch(client, 'campaigns',
      ['id','name','channel','segment','owner_id','objective','budget_inr',
       'planned_start','planned_end','status','idea_rank','scale_rule','change_rule','stop_rule','created_at'],
      campaignRows,
    );

    // Brands
    const brandRows = (seedData.brands as SeedRow[]).map(b => [b.id, b.name, b.industry ?? null, b.owner_id, b.qualification_status, b.created_at]);
    await batch(client, 'brands', ['id','name','industry','owner_id','qualification_status','created_at'], brandRows);

    // Contacts (dedupe)
    const contactSeen = new Set<string>();
    const contactRows: unknown[][] = [];
    for (const c of (seedData.contacts as SeedRow[])) {
      if (contactSeen.has(c.id as string)) continue;
      contactSeen.add(c.id as string);
      contactRows.push([c.id, c.brand_id, c.name, c.job_title ?? null]);
    }
    await batch(client, 'contacts', ['id','brand_id','name','job_title'], contactRows);

    // Interactions (dedupe)
    const intSeen = new Set<string>();
    const intRows: unknown[][] = [];
    for (const i of (seedData.interactions as SeedRow[])) {
      if (intSeen.has(i.id as string)) continue;
      intSeen.add(i.id as string);
      intRows.push([i.id, i.brand_id, i.contact_id ?? null, i.campaign_id ?? null, i.event_type, i.outcome ?? null, i.occurred_at, i.attempt_id ?? null]);
    }
    await batch(client, 'interactions', ['id','brand_id','contact_id','campaign_id','event_type','outcome','occurred_at','attempt_id'], intRows);

    // Opportunities
    const oppRows = (seedData.opportunities as SeedRow[]).map(o => [
      o.id, o.brand_id, o.campaign_id, o.name, o.support_type, o.stage,
      o.proposed_value_inr ?? 0, o.confirmed_value_inr ?? 0, o.cash_received_inr ?? 0,
      o.owner_id, o.created_at, o.stage_updated_at,
    ]);
    await batch(client, 'opportunities',
      ['id','brand_id','campaign_id','name','support_type','stage','proposed_value_inr',
       'confirmed_value_inr','cash_received_inr','owner_id','created_at','stage_updated_at'],
      oppRows,
    );

    // Opportunity history
    const histSeen = new Set<string>();
    const histRows: unknown[][] = [];
    for (const h of (seedData.opportunity_history as SeedRow[])) {
      if (histSeen.has(h.id as string)) continue;
      histSeen.add(h.id as string);
      histRows.push([h.id, h.opportunity_id, h.stage, h.proposed_value_inr ?? 0, h.confirmed_value_inr ?? 0, h.effective_at]);
    }
    await batch(client, 'opportunity_history',
      ['id','opportunity_id','stage','proposed_value_inr','confirmed_value_inr','effective_at'], histRows);

    // Targets
    const targetRows = (seedData.targets as SeedRow[]).map(t => [t.effective_at, t.qualified_brands_goal, t.confirmed_partnerships_goal, t.cash_target_inr, t.scenario, t.target_version]);
    await batch(client, 'targets',
      ['effective_at','qualified_brands_goal','confirmed_partnerships_goal','cash_target_inr','scenario','target_version'],
      targetRows, '');

    // Qualification history
    const qualSeen = new Set<string>();
    const qualRows: unknown[][] = [];
    for (const q of (seedData.qualification_history as SeedRow[])) {
      if (qualSeen.has(q.id as string)) continue;
      qualSeen.add(q.id as string);
      qualRows.push([q.id, q.brand_id, q.status, q.effective_at]);
    }
    await batch(client, 'qualification_history', ['id','brand_id','status','effective_at'], qualRows);

    // Assumptions
    const assumptions: [string, number, string][] = [
      ['collection_rate_base', 0.80, 'Fraction of signed cash value actually collected (base scenario)'],
      ['collection_rate_stretch', 0.90, 'Fraction of signed cash value actually collected (stretch scenario)'],
      ['avg_cash_deal_base', 100000, 'Average cash deal size, base scenario (₹)'],
      ['avg_cash_deal_stretch', 115000, 'Average cash deal size, stretch scenario (₹)'],
      ['runway_weeks', 16, 'Weeks of runway for next edition'],
      ['warm_prospects_base', 60, 'Warm prospects target, base'],
      ['warm_prospects_stretch', 85, 'Warm prospects target, stretch'],
      ['warm_meeting_rate_base', 0.80, 'P(meeting | warm prospect), base'],
      ['warm_meeting_rate_stretch', 0.82, 'P(meeting | warm prospect), stretch'],
      ['warm_proposal_rate_base', 0.65, 'P(proposal | meeting), base'],
      ['warm_proposal_rate_stretch', 0.70, 'P(proposal | meeting), stretch'],
      ['warm_win_rate_base', 0.90, 'P(signed | proposal), warm, base'],
      ['warm_win_rate_stretch', 0.92, 'P(signed | proposal), warm, stretch'],
      ['cold_prospects_cap', 100, 'Cold prospects cap for next edition'],
      ['cold_win_rate_base', 0.05, 'P(signed | opportunity), cold, base'],
      ['cold_win_rate_stretch', 0.09, 'P(signed | opportunity), cold, stretch'],
      ['cold_avg_deal', 68788, 'Cold average proposed deal size (₹)'],
      ['inkind_share_base', 0.17, 'In-kind share of deals, base'],
      ['inkind_share_stretch', 0.08, 'In-kind share of deals, stretch'],
      ['stage_prob_prospecting', 0.05, 'Weighted pipeline probability: prospecting stage'],
      ['stage_prob_contacted', 0.10, 'Weighted pipeline probability: contacted stage'],
      ['stage_prob_proposal_sent', 0.35, 'Weighted pipeline probability: proposal_sent stage'],
      ['stage_prob_negotiating_warm', 0.60, 'Weighted pipeline probability: negotiating, warm channel'],
      ['stage_prob_negotiating_cold', 0.15, 'Weighted pipeline probability: negotiating, cold channel'],
      ['cash_target_base', 1930000, 'Base cash target ₹19.3L'],
      ['cash_target_stretch', 4400000, 'Stretch cash target ₹44.0L'],
      ['signing_cutoff_days', 21, 'Days before festival: deals signed after this may miss collection'],
    ];
    for (const [key, value, note] of assumptions) {
      await client.query(
        `INSERT INTO assumptions (key,value,note) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, note=EXCLUDED.note`,
        [key, value, note],
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

function seedSqlite() {
  const { resetDb, getDb } = require('@/lib/db');
  resetDb();
  const db = getDb();
  const data = seedData as Record<string, SeedRow[]>;

  const run = (sql: string, ...params: unknown[]) => db.prepare(sql).run(...params);

  for (const [id, name] of [['T01','Riya Kapoor'],['T02','Kabir Shah'],['T03','Meera Iyer'],['T05','Nisha Rao']]) {
    run('INSERT OR IGNORE INTO team (id,name) VALUES (?,?)', id, name);
  }
  for (const c of data.campaigns) {
    run('INSERT OR IGNORE INTO campaigns (id,name,channel,segment,owner_id,objective,budget_inr,planned_start,planned_end,status,idea_rank,scale_rule,change_rule,stop_rule,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      c.id, c.name, c.channel, c.segment, c.owner_id, c.objective, c.budget_inr, c.planned_start, c.planned_end, c.status, c.idea_rank ?? null, c.scale_rule, c.change_rule, c.stop_rule, c.created_at);
  }
  for (const b of data.brands) {
    run('INSERT OR IGNORE INTO brands (id,name,industry,owner_id,qualification_status,created_at) VALUES (?,?,?,?,?,?)',
      b.id, b.name, b.industry ?? null, b.owner_id, b.qualification_status, b.created_at);
  }
  const cSeen = new Set<string>();
  for (const c of (data.contacts ?? [])) {
    if (cSeen.has(c.id as string)) continue; cSeen.add(c.id as string);
    run('INSERT OR IGNORE INTO contacts (id,brand_id,name,job_title) VALUES (?,?,?,?)', c.id, c.brand_id, c.name, c.job_title ?? null);
  }
  const iSeen = new Set<string>();
  for (const i of data.interactions) {
    if (iSeen.has(i.id as string)) continue; iSeen.add(i.id as string);
    run('INSERT OR IGNORE INTO interactions (id,brand_id,contact_id,campaign_id,event_type,outcome,occurred_at,attempt_id) VALUES (?,?,?,?,?,?,?,?)',
      i.id, i.brand_id, i.contact_id ?? null, i.campaign_id ?? null, i.event_type, i.outcome ?? null, i.occurred_at, i.attempt_id ?? null);
  }
  for (const o of data.opportunities) {
    run('INSERT OR IGNORE INTO opportunities (id,brand_id,campaign_id,name,support_type,stage,proposed_value_inr,confirmed_value_inr,cash_received_inr,owner_id,created_at,stage_updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      o.id, o.brand_id, o.campaign_id, o.name, o.support_type, o.stage, o.proposed_value_inr ?? 0, o.confirmed_value_inr ?? 0, o.cash_received_inr ?? 0, o.owner_id, o.created_at, o.stage_updated_at);
  }
  const hSeen = new Set<string>();
  for (const h of data.opportunity_history) {
    if (hSeen.has(h.id as string)) continue; hSeen.add(h.id as string);
    run('INSERT OR IGNORE INTO opportunity_history (id,opportunity_id,stage,proposed_value_inr,confirmed_value_inr,effective_at) VALUES (?,?,?,?,?,?)',
      h.id, h.opportunity_id, h.stage, h.proposed_value_inr ?? 0, h.confirmed_value_inr ?? 0, h.effective_at);
  }
  for (const t of data.targets) {
    run('INSERT OR IGNORE INTO targets (effective_at,qualified_brands_goal,confirmed_partnerships_goal,cash_target_inr,scenario,target_version) VALUES (?,?,?,?,?,?)',
      t.effective_at, t.qualified_brands_goal, t.confirmed_partnerships_goal, t.cash_target_inr, t.scenario, t.target_version);
  }
  const qSeen = new Set<string>();
  for (const q of (data.qualification_history ?? [])) {
    if (qSeen.has(q.id as string)) continue; qSeen.add(q.id as string);
    run('INSERT OR IGNORE INTO qualification_history (id,brand_id,status,effective_at) VALUES (?,?,?,?)', q.id, q.brand_id, q.status, q.effective_at);
  }
}

export async function POST(req: NextRequest) {
  const secret = process.env.SEED_SECRET;
  if (secret) {
    const auth = req.headers.get('x-seed-secret') ?? '';
    if (auth !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const url = getDbUrl();
    if (isPostgres(url)) {
      await seedPostgres();
    } else {
      seedSqlite();
    }
    return NextResponse.json({ ok: true, message: 'Database reset and re-seeded' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
