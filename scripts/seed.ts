#!/usr/bin/env node
import path from 'path';
import fs from 'fs';

const DB_URL = process.env.POSTGRES_URL ?? process.env.DATABASE_URL ?? '';
const SEED_PATH = path.join(process.cwd(), '..', 'seed.json');

function isPostgresUrl(url: string): boolean {
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

// ---- SQLite seed (original logic, unchanged) ----

function seedSqlite() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Database = require('better-sqlite3') as typeof import('better-sqlite3');
  const DB_PATH = path.join(process.cwd(), 'data', 'growth.db');

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
    console.log('Removed existing DB');
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(fs.readFileSync(path.join(process.cwd(), 'scripts', 'schema.sql'), 'utf-8'));

  const raw = JSON.parse(fs.readFileSync(SEED_PATH, 'utf-8'));

  // ----- TEAM -----
  const insertTeam = db.prepare('INSERT OR IGNORE INTO team (id, name) VALUES (?, ?)');
  const teamData = [
    { id: 'T01', name: 'Riya Kapoor' },
    { id: 'T02', name: 'Kabir Shah' },
    { id: 'T03', name: 'Meera Iyer' },
    { id: 'T05', name: 'Nisha Rao' },
  ];
  for (const t of teamData) insertTeam.run(t.id, t.name);

  // ----- CAMPAIGNS -----
  const campaignMeta: Record<string, { segment: string; budget: number; idea_rank: number | null; scale_rule: string; change_rule: string; stop_rule: string }> = {
    SC01: {
      segment: 'cold', budget: 20000, idea_rank: null,
      scale_rule: 'Reply rate ≥15% and meeting rate ≥8%',
      change_rule: 'Reply rate 8–14% or meeting rate 4–7%',
      stop_rule: 'Reply rate <8% after 50 sends or 0 meetings after 30 sends',
    },
    SC02: {
      segment: 'warm', budget: 15000, idea_rank: 2,
      scale_rule: '≥5 intros/week and win rate ≥70%',
      change_rule: 'Intro volume drops below 3/week',
      stop_rule: 'Win rate <50% over 10+ opps',
    },
    SC03: {
      segment: 'cold', budget: 10000, idea_rank: null,
      scale_rule: 'Reply rate ≥20% and opp rate ≥10%',
      change_rule: 'Reply rate 10–19%',
      stop_rule: 'Reply rate <10% after 40 sends or 0 opps after 20 replies',
    },
    SC04: {
      segment: 'warm', budget: 8000, idea_rank: 3,
      scale_rule: '≥5 inbound/week and opp rate ≥60%',
      change_rule: 'Inbound <3/week',
      stop_rule: 'Opp rate <30% over 10+ inbounds',
    },
    SC05: {
      segment: 'warm', budget: 50000, idea_rank: 4,
      scale_rule: '≥5 referrals/week and win rate ≥80%',
      change_rule: 'Referral volume drops below 3/week',
      stop_rule: 'Win rate <60% over 10+ opps',
    },
    SC06: {
      segment: 'cold', budget: 5000, idea_rank: 5,
      scale_rule: 'Reply rate ≥20% and 1+ deals signed',
      change_rule: 'Reply rate 10–19%',
      stop_rule: '0 meetings after 40 sends or 0 signed by T-8 weeks',
    },
  };

  const insertCampaign = db.prepare(`INSERT OR IGNORE INTO campaigns
    (id,name,channel,segment,owner_id,objective,budget_inr,planned_start,planned_end,status,idea_rank,scale_rule,change_rule,stop_rule,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const c of raw.campaigns) {
    const id: string = c.sponsor_campaign_id;
    const meta = campaignMeta[id] ?? { segment: 'cold', budget: 0, idea_rank: null, scale_rule: '', change_rule: '', stop_rule: '' };
    insertCampaign.run(
      id, c.campaign_name, c.channel, meta.segment, c.owner_id, c.objective,
      meta.budget, c.planned_start_at, c.planned_end_at, 'active',
      meta.idea_rank, meta.scale_rule, meta.change_rule, meta.stop_rule, c.created_at
    );
  }

  // ----- BRANDS -----
  const insertBrand = db.prepare(`INSERT OR IGNORE INTO brands (id,name,industry,owner_id,qualification_status,created_at) VALUES (?,?,?,?,?,?)`);
  for (const b of raw.brands) {
    insertBrand.run(b.brand_id, b.brand_name, b.industry ?? null, b.owner_id, b.qualification_status, b.created_at);
  }

  // ----- CONTACTS -----
  const insertContact = db.prepare(`INSERT OR IGNORE INTO contacts (id,brand_id,name,job_title) VALUES (?,?,?,?)`);
  const contactSeen = new Set<string>();
  for (const c of (raw.contacts ?? [])) {
    if (contactSeen.has(c.contact_id)) continue;
    contactSeen.add(c.contact_id);
    insertContact.run(c.contact_id, c.brand_id, c.contact_name, c.job_title ?? null);
  }

  // ----- INTERACTIONS (dedupe) -----
  const insertInteraction = db.prepare(`INSERT OR IGNORE INTO interactions (id,brand_id,contact_id,campaign_id,event_type,outcome,occurred_at,attempt_id) VALUES (?,?,?,?,?,?,?,?)`);
  const interactionSeen = new Set<string>();
  for (const i of raw.interactions) {
    if (interactionSeen.has(i.interaction_id)) continue;
    interactionSeen.add(i.interaction_id);
    insertInteraction.run(i.interaction_id, i.brand_id, i.contact_id ?? null, i.sponsor_campaign_id ?? null, i.event_type, i.outcome ?? null, i.occurred_at, i.attempt_id ?? null);
  }

  // ----- OPPORTUNITIES -----
  const insertOpp = db.prepare(`INSERT OR IGNORE INTO opportunities
    (id,brand_id,campaign_id,name,support_type,stage,proposed_value_inr,confirmed_value_inr,cash_received_inr,owner_id,created_at,stage_updated_at)
    VALUES (?,?,?,?,?,?,?,?,0,?,?,?)`);
  for (const o of raw.opportunities) {
    insertOpp.run(o.opportunity_id, o.brand_id, o.sponsor_campaign_id, o.opportunity_name, o.support_type, o.stage, o.proposed_value_inr ?? 0, o.confirmed_value_inr ?? 0, o.owner_id, o.created_at, o.stage_updated_at);
  }

  // ----- OPPORTUNITY HISTORY (dedupe) -----
  const insertOppHist = db.prepare(`INSERT OR IGNORE INTO opportunity_history (id,opportunity_id,stage,proposed_value_inr,confirmed_value_inr,effective_at) VALUES (?,?,?,?,?,?)`);
  const histSeen = new Set<string>();
  for (const h of raw.opportunity_history) {
    if (histSeen.has(h.history_id)) continue;
    histSeen.add(h.history_id);
    insertOppHist.run(h.history_id, h.opportunity_id, h.stage, h.proposed_value_inr ?? 0, h.confirmed_value_inr ?? 0, h.effective_at);
  }

  // ----- TARGETS -----
  const insertTarget = db.prepare(`INSERT OR IGNORE INTO targets (effective_at,qualified_brands_goal,confirmed_partnerships_goal,cash_target_inr,scenario,target_version) VALUES (?,?,?,?,?,?)`);
  for (const t of raw.targets) {
    insertTarget.run(t.effective_at, t.qualified_brands_goal, t.confirmed_partnerships_goal, 1930000, 'base', t.target_version);
  }
  insertTarget.run('2025-01-15T09:00:00+05:30', 55, 28, 4400000, 'stretch', 'Stretch plan');

  // ----- QUALIFICATION HISTORY -----
  const insertQualHist = db.prepare(`INSERT OR IGNORE INTO qualification_history (id,brand_id,status,effective_at) VALUES (?,?,?,?)`);
  const qualSeen = new Set<string>();
  for (const q of (raw.qualification_history ?? [])) {
    const qid = q.qualification_id ?? (q.brand_id + '_' + q.effective_at);
    if (qualSeen.has(qid)) continue;
    qualSeen.add(qid);
    insertQualHist.run(qid, q.brand_id, q.qualification_status, q.effective_at);
  }

  // ----- ASSUMPTIONS -----
  const insertAssumption = db.prepare(`INSERT OR REPLACE INTO assumptions (key,value,note) VALUES (?,?,?)`);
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
  for (const [key, value, note] of assumptions) insertAssumption.run(key, value, note);

  db.close();
  console.log(`✅ Seed complete (SQLite): ${DB_PATH}`);
  console.log(`   ${raw.brands.length} brands, ${raw.contacts?.length ?? 0} contacts`);
  console.log(`   ${interactionSeen.size} interactions (deduped from ${raw.interactions.length} raw)`);
  console.log(`   ${raw.opportunities.length} opportunities, ${histSeen.size} history rows`);
}

// ---- Postgres seed ----

// Batch insert helper: splits rows into chunks and inserts with multi-value INSERT
async function batchInsert(
  client: import('pg').PoolClient,
  table: string,
  columns: string[],
  rows: unknown[][],
  onConflict = 'ON CONFLICT DO NOTHING',
  chunkSize = 100
) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const placeholders = chunk.map((_, ri) =>
      `(${columns.map((__, ci) => `$${ri * columns.length + ci + 1}`).join(',')})`
    ).join(',');
    const values = chunk.flat();
    await client.query(
      `INSERT INTO ${table} (${columns.join(',')}) VALUES ${placeholders} ${onConflict}`,
      values
    );
  }
}

async function seedPostgres() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require('pg') as typeof import('pg');
  const pool = new Pool({
    connectionString: DB_URL,
    ssl: DB_URL.includes('localhost') ? false : { rejectUnauthorized: false },
  });

  const raw = JSON.parse(fs.readFileSync(SEED_PATH, 'utf-8'));
  const schemaPath = path.join(process.cwd(), 'scripts', 'schema-postgres.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schemaSql);
    console.log('Schema applied');

    // ----- TEAM -----
    const teamData = [
      ['T01', 'Riya Kapoor'], ['T02', 'Kabir Shah'],
      ['T03', 'Meera Iyer'], ['T05', 'Nisha Rao'],
    ];
    await batchInsert(client, 'team', ['id','name'], teamData);
    console.log('Team done');

    // ----- CAMPAIGNS -----
    const campaignMeta: Record<string, { segment: string; budget: number; idea_rank: number | null; scale_rule: string; change_rule: string; stop_rule: string }> = {
      SC01: { segment: 'cold', budget: 20000, idea_rank: null, scale_rule: 'Reply rate ≥15% and meeting rate ≥8%', change_rule: 'Reply rate 8–14% or meeting rate 4–7%', stop_rule: 'Reply rate <8% after 50 sends or 0 meetings after 30 sends' },
      SC02: { segment: 'warm', budget: 15000, idea_rank: 2, scale_rule: '≥5 intros/week and win rate ≥70%', change_rule: 'Intro volume drops below 3/week', stop_rule: 'Win rate <50% over 10+ opps' },
      SC03: { segment: 'cold', budget: 10000, idea_rank: null, scale_rule: 'Reply rate ≥20% and opp rate ≥10%', change_rule: 'Reply rate 10–19%', stop_rule: 'Reply rate <10% after 40 sends or 0 opps after 20 replies' },
      SC04: { segment: 'warm', budget: 8000, idea_rank: 3, scale_rule: '≥5 inbound/week and opp rate ≥60%', change_rule: 'Inbound <3/week', stop_rule: 'Opp rate <30% over 10+ inbounds' },
      SC05: { segment: 'warm', budget: 50000, idea_rank: 4, scale_rule: '≥5 referrals/week and win rate ≥80%', change_rule: 'Referral volume drops below 3/week', stop_rule: 'Win rate <60% over 10+ opps' },
      SC06: { segment: 'cold', budget: 5000, idea_rank: 5, scale_rule: 'Reply rate ≥20% and 1+ deals signed', change_rule: 'Reply rate 10–19%', stop_rule: '0 meetings after 40 sends or 0 signed by T-8 weeks' },
    };
    const campaignRows = raw.campaigns.map((c: Record<string, unknown>) => {
      const id = c.sponsor_campaign_id as string;
      const meta = campaignMeta[id] ?? { segment: 'cold', budget: 0, idea_rank: null, scale_rule: '', change_rule: '', stop_rule: '' };
      return [id, c.campaign_name, c.channel, meta.segment, c.owner_id, c.objective, meta.budget, c.planned_start_at, c.planned_end_at, 'active', meta.idea_rank, meta.scale_rule, meta.change_rule, meta.stop_rule, c.created_at];
    });
    await batchInsert(client, 'campaigns', ['id','name','channel','segment','owner_id','objective','budget_inr','planned_start','planned_end','status','idea_rank','scale_rule','change_rule','stop_rule','created_at'], campaignRows);
    console.log('Campaigns done');

    // ----- BRANDS -----
    const brandRows = raw.brands.map((b: Record<string, unknown>) => [b.brand_id, b.brand_name, b.industry ?? null, b.owner_id, b.qualification_status, b.created_at]);
    await batchInsert(client, 'brands', ['id','name','industry','owner_id','qualification_status','created_at'], brandRows);
    console.log('Brands done');

    // ----- CONTACTS -----
    const contactSeen = new Set<string>();
    const contactRows: unknown[][] = [];
    for (const c of (raw.contacts ?? [])) {
      if (contactSeen.has(c.contact_id)) continue;
      contactSeen.add(c.contact_id);
      contactRows.push([c.contact_id, c.brand_id, c.contact_name, c.job_title ?? null]);
    }
    await batchInsert(client, 'contacts', ['id','brand_id','name','job_title'], contactRows);
    console.log('Contacts done');

    // ----- INTERACTIONS -----
    const interactionSeen = new Set<string>();
    const interactionRows: unknown[][] = [];
    for (const i of raw.interactions) {
      if (interactionSeen.has(i.interaction_id)) continue;
      interactionSeen.add(i.interaction_id);
      interactionRows.push([i.interaction_id, i.brand_id, i.contact_id ?? null, i.sponsor_campaign_id ?? null, i.event_type, i.outcome ?? null, i.occurred_at, i.attempt_id ?? null]);
    }
    await batchInsert(client, 'interactions', ['id','brand_id','contact_id','campaign_id','event_type','outcome','occurred_at','attempt_id'], interactionRows);
    console.log('Interactions done');

    // ----- OPPORTUNITIES -----
    const oppRows = raw.opportunities.map((o: Record<string, unknown>) => [o.opportunity_id, o.brand_id, o.sponsor_campaign_id, o.opportunity_name, o.support_type, o.stage, o.proposed_value_inr ?? 0, o.confirmed_value_inr ?? 0, 0, o.owner_id, o.created_at, o.stage_updated_at]);
    await batchInsert(client, 'opportunities', ['id','brand_id','campaign_id','name','support_type','stage','proposed_value_inr','confirmed_value_inr','cash_received_inr','owner_id','created_at','stage_updated_at'], oppRows);
    console.log('Opportunities done');

    // ----- OPPORTUNITY HISTORY -----
    const histSeen = new Set<string>();
    const histRows: unknown[][] = [];
    for (const h of raw.opportunity_history) {
      if (histSeen.has(h.history_id)) continue;
      histSeen.add(h.history_id);
      histRows.push([h.history_id, h.opportunity_id, h.stage, h.proposed_value_inr ?? 0, h.confirmed_value_inr ?? 0, h.effective_at]);
    }
    await batchInsert(client, 'opportunity_history', ['id','opportunity_id','stage','proposed_value_inr','confirmed_value_inr','effective_at'], histRows);
    console.log('Opportunity history done');

    // ----- TARGETS -----
    const targetRows = raw.targets.map((t: Record<string, unknown>) => [t.effective_at, t.qualified_brands_goal, t.confirmed_partnerships_goal, 1930000, 'base', t.target_version]);
    targetRows.push(['2025-01-15T09:00:00+05:30', 55, 28, 4400000, 'stretch', 'Stretch plan']);
    await batchInsert(client, 'targets', ['effective_at','qualified_brands_goal','confirmed_partnerships_goal','cash_target_inr','scenario','target_version'], targetRows, '');
    console.log('Targets done');

    // ----- QUALIFICATION HISTORY -----
    const qualSeen = new Set<string>();
    const qualRows: unknown[][] = [];
    for (const q of (raw.qualification_history ?? [])) {
      const qid = q.qualification_id ?? (q.brand_id + '_' + q.effective_at);
      if (qualSeen.has(qid)) continue;
      qualSeen.add(qid);
      qualRows.push([qid, q.brand_id, q.qualification_status, q.effective_at]);
    }
    await batchInsert(client, 'qualification_history', ['id','brand_id','status','effective_at'], qualRows);
    console.log('Qualification history done');

    // ----- ASSUMPTIONS -----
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
        `INSERT INTO assumptions (key, value, note) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, note=EXCLUDED.note`,
        [key, value, note]
      );
    }
    console.log('Assumptions done');

    await client.query('COMMIT');
    console.log(`✅ Seed complete (Postgres): ${DB_URL.replace(/:[^@]+@/, ':***@')}`);
    console.log(`   ${raw.brands.length} brands, ${contactSeen.size} contacts`);
    console.log(`   ${interactionSeen.size} interactions (deduped from ${raw.interactions.length} raw)`);
    console.log(`   ${raw.opportunities.length} opportunities, ${histSeen.size} history rows`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

// ---- Main ----

async function main() {
  if (isPostgresUrl(DB_URL)) {
    await seedPostgres();
  } else {
    seedSqlite();
  }
}

main().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
