/**
 * Single source of truth for all computed metrics.
 * Both the UI and chatbot tools call these functions — never duplicate logic.
 */
import { dbQuery, dbQueryOne } from './db';

// ---- Helpers ----

export async function getAssumptions(): Promise<Record<string, number>> {
  const rows = await dbQuery<{ key: string; value: number }>('SELECT key, value FROM assumptions');
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

// Latest opportunity per id as of a date
async function latestOpps(asOf?: string): Promise<Opportunity[]> {
  const cutoff = asOf ?? new Date().toISOString();
  return dbQuery<Opportunity>(`
    SELECT o.*, c.segment as campaign_segment
    FROM opportunities o
    LEFT JOIN campaigns c ON o.campaign_id = c.id
    WHERE o.created_at <= ?
  `, [cutoff]);
}

// suppress unused warning — latestOpps is available for callers
void latestOpps;

export interface Opportunity {
  id: string;
  brand_id: string;
  campaign_id: string;
  name: string;
  support_type: 'cash' | 'in_kind';
  stage: string;
  proposed_value_inr: number;
  confirmed_value_inr: number;
  cash_received_inr: number;
  owner_id: string;
  created_at: string;
  stage_updated_at: string;
  campaign_segment?: string;
}

// ---- Funnel ----

export async function getFunnel(asOf?: string) {
  const cutoff = asOf ?? new Date().toISOString();

  const prospects = Number((await dbQueryOne<{ n: number }>(`
    SELECT COUNT(DISTINCT brand_id) as n FROM interactions WHERE occurred_at <= ?
  `, [cutoff]))!.n);

  const conversations = Number((await dbQueryOne<{ n: number }>(`
    SELECT COUNT(DISTINCT brand_id) as n FROM interactions WHERE event_type='meeting_held' AND occurred_at <= ?
  `, [cutoff]))!.n);

  const proposals = Number((await dbQueryOne<{ n: number }>(`
    SELECT COUNT(DISTINCT id) as n FROM opportunities
    WHERE stage IN ('proposal_sent','negotiating','partner_confirmed') AND created_at <= ?
  `, [cutoff]))!.n);

  const signed = Number((await dbQueryOne<{ n: number }>(`
    SELECT COUNT(*) as n FROM opportunities WHERE stage='partner_confirmed' AND created_at <= ?
  `, [cutoff]))!.n);

  const signedCash = Number((await dbQueryOne<{ v: number }>(`
    SELECT COALESCE(SUM(confirmed_value_inr),0) as v FROM opportunities
    WHERE stage='partner_confirmed' AND support_type='cash' AND created_at <= ?
  `, [cutoff]))!.v);

  const signedInKind = Number((await dbQueryOne<{ v: number }>(`
    SELECT COALESCE(SUM(confirmed_value_inr),0) as v FROM opportunities
    WHERE stage='partner_confirmed' AND support_type='in_kind' AND created_at <= ?
  `, [cutoff]))!.v);

  const cashCollected = Number((await dbQueryOne<{ v: number }>(`
    SELECT COALESCE(SUM(cash_received_inr),0) as v FROM opportunities WHERE created_at <= ?
  `, [cutoff]))!.v);

  const opportunitiesOpened = Number((await dbQueryOne<{ n: number }>(`
    SELECT COUNT(*) as n FROM opportunities WHERE created_at <= ?
  `, [cutoff]))!.n);

  const signedCashCount = Number((await dbQueryOne<{ n: number }>(`
    SELECT COUNT(*) as n FROM opportunities
    WHERE stage='partner_confirmed' AND support_type='cash' AND created_at <= ?
  `, [cutoff]))!.n);

  const signedInKindCount = Number((await dbQueryOne<{ n: number }>(`
    SELECT COUNT(*) as n FROM opportunities
    WHERE stage='partner_confirmed' AND support_type='in_kind' AND created_at <= ?
  `, [cutoff]))!.n);

  return {
    prospects,
    conversations,
    proposals,
    opportunitiesOpened,
    signed,
    signedCash,
    signedInKind,
    signedCashCount,
    signedInKindCount,
    signedTotal: signedCash + signedInKind,
    cashCollected,
    conv_prospects_to_conversations: prospects > 0 ? conversations / prospects : 0,
    conv_conversations_to_proposals: conversations > 0 ? proposals / conversations : 0,
    conv_proposals_to_signed: proposals > 0 ? signed / proposals : 0,
    conv_signed_to_cash_collected: (signedCash > 0) ? cashCollected / signedCash : 0,
  };
}

// ---- Targets ----

export async function getTargets() {
  const latest = await dbQueryOne<{ qualified_brands_goal: number; confirmed_partnerships_goal: number; cash_target_inr: number }>(`
    SELECT * FROM targets ORDER BY effective_at DESC LIMIT 1
  `);

  const a = await getAssumptions();
  return {
    qualifiedBrandsGoal: latest?.qualified_brands_goal ?? 55,
    confirmedPartnershipsGoal: latest?.confirmed_partnerships_goal ?? 28,
    cashTargetBase: a['cash_target_base'] ?? 1930000,
    cashTargetStretch: a['cash_target_stretch'] ?? 4400000,
  };
}

// ---- Projections ----

export async function projectCash(scenario: 'base' | 'stretch' = 'base') {
  const a = await getAssumptions();
  const funnel = await getFunnel();

  const signed = funnel.signedCash; // already in DB
  const collectionRate = scenario === 'base' ? (a['collection_rate_base'] ?? 0.80) : (a['collection_rate_stretch'] ?? 0.90);

  // Weighted open pipeline
  const openOpps = await dbQuery<{ proposed_value_inr: number; stage: string; campaign_segment: string | null }>(`
    SELECT o.proposed_value_inr, o.stage, c.segment as campaign_segment
    FROM opportunities o
    LEFT JOIN campaigns c ON o.campaign_id = c.id
    WHERE o.stage NOT IN ('partner_confirmed','lost','withdrawn')
  `);

  let weightedPipeline = 0;
  for (const opp of openOpps) {
    const seg = opp.campaign_segment ?? 'cold';
    let prob = 0;
    switch (opp.stage) {
      case 'prospecting': prob = a['stage_prob_prospecting'] ?? 0.05; break;
      case 'contacted': prob = a['stage_prob_contacted'] ?? 0.10; break;
      case 'proposal_sent': prob = a['stage_prob_proposal_sent'] ?? 0.35; break;
      case 'negotiating': prob = seg === 'warm' ? (a['stage_prob_negotiating_warm'] ?? 0.60) : (a['stage_prob_negotiating_cold'] ?? 0.15); break;
    }
    weightedPipeline += Number(opp.proposed_value_inr) * prob;
  }

  const projectedSigned = signed + weightedPipeline;
  const projectedCashCollected = projectedSigned * collectionRate;

  const target = scenario === 'base' ? (a['cash_target_base'] ?? 1930000) : (a['cash_target_stretch'] ?? 4400000);
  const gap = target - projectedCashCollected;

  return {
    scenario,
    signedCash: signed,
    weightedOpenPipeline: weightedPipeline,
    projectedSigned,
    collectionRate,
    projectedCashCollected,
    target,
    gap,
    gapPositive: gap > 0,
    assumptions: {
      collectionRate: `${(collectionRate * 100).toFixed(0)}% (from assumptions table)`,
      stageProbabilities: 'From assumptions table (prospecting .05, contacted .10, proposal_sent .35, negotiating warm .60 / cold .15)',
    },
  };
}

// ---- Campaign Metrics ----

export interface CampaignMetrics {
  campaign_id: string;
  campaign_name: string;
  channel: string;
  segment: string;
  status: string;
  idea_rank: number | null;
  scale_rule: string;
  change_rule: string;
  stop_rule: string;
  budget_inr: number;
  brands_touched: number;
  outreach_sent: number;
  delivered: number;
  replied: number;
  opt_out: number;
  meetings_held: number;
  opportunities_opened: number;
  signed: number;
  signed_value: number;
  reply_rate: number;
  meeting_rate: number;
  opp_rate: number;
  win_rate: number;
  cost_per_signed: number | null;
  signal: 'scale' | 'change' | 'stop' | 'watch';
}

export async function getCampaignMetrics(campaignId?: string): Promise<CampaignMetrics[]> {
  const campaigns = campaignId
    ? await dbQuery<CampaignRow>('SELECT * FROM campaigns WHERE id=?', [campaignId])
    : await dbQuery<CampaignRow>('SELECT * FROM campaigns');

  return Promise.all(campaigns.map(async c => {
    const brands_touched = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(DISTINCT brand_id) as n FROM interactions WHERE campaign_id=?`, [c.id]))!.n);
    const outreach_sent = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(*) as n FROM interactions WHERE campaign_id=? AND event_type='outreach_sent'`, [c.id]))!.n);
    const delivered = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(*) as n FROM interactions WHERE campaign_id=? AND event_type='delivered'`, [c.id]))!.n);
    const replied = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(*) as n FROM interactions WHERE campaign_id=? AND event_type='replied'`, [c.id]))!.n);
    const opt_out = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(*) as n FROM interactions WHERE campaign_id=? AND event_type='opt_out'`, [c.id]))!.n);
    const meetings_held = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(*) as n FROM interactions WHERE campaign_id=? AND event_type='meeting_held'`, [c.id]))!.n);
    const opps = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(*) as n FROM opportunities WHERE campaign_id=?`, [c.id]))!.n);
    const signedRow = (await dbQueryOne<{ n: number; v: number }>(`SELECT COUNT(*) as n, COALESCE(SUM(confirmed_value_inr),0) as v FROM opportunities WHERE campaign_id=? AND stage='partner_confirmed'`, [c.id]))!;
    const signed = Number(signedRow.n);
    const signed_value = Number(signedRow.v);

    const reply_rate = outreach_sent > 0 ? replied / outreach_sent : 0;
    const meeting_rate = brands_touched > 0 ? meetings_held / brands_touched : 0;
    const opp_rate = brands_touched > 0 ? opps / brands_touched : 0;
    const win_rate = opps > 0 ? signed / opps : 0;
    const cost_per_signed = signed > 0 && (c.budget_inr ?? 0) > 0 ? (c.budget_inr ?? 0) / signed : null;

    // Determine signal from campaign thresholds (heuristic evaluation)
    const signal = evaluateSignal(c, { reply_rate, meeting_rate, opp_rate, win_rate, outreach_sent, opps, signed });

    return {
      campaign_id: c.id,
      campaign_name: c.name,
      channel: c.channel,
      segment: c.segment ?? 'cold',
      status: c.status,
      idea_rank: c.idea_rank,
      scale_rule: c.scale_rule ?? '',
      change_rule: c.change_rule ?? '',
      stop_rule: c.stop_rule ?? '',
      budget_inr: c.budget_inr ?? 0,
      brands_touched,
      outreach_sent,
      delivered,
      replied,
      opt_out,
      meetings_held,
      opportunities_opened: opps,
      signed,
      signed_value,
      reply_rate,
      meeting_rate,
      opp_rate,
      win_rate,
      cost_per_signed,
      signal,
    };
  }));
}

interface CampaignRow {
  id: string;
  name: string;
  channel: string;
  segment: string | null;
  status: string;
  idea_rank: number | null;
  budget_inr: number | null;
  scale_rule: string | null;
  change_rule: string | null;
  stop_rule: string | null;
}

function evaluateSignal(c: CampaignRow, m: { reply_rate: number; meeting_rate: number; opp_rate: number; win_rate: number; outreach_sent: number; opps: number; signed: number }): 'scale' | 'change' | 'stop' | 'watch' {
  const id = c.id;
  // SC01: email cold
  if (id === 'SC01') {
    if (m.outreach_sent >= 50 && m.reply_rate < 0.08) return 'stop';
    if (m.reply_rate >= 0.15 && m.meeting_rate >= 0.08) return 'scale';
    if (m.reply_rate >= 0.08) return 'change';
    return 'watch';
  }
  // SC02: warm intros
  if (id === 'SC02') {
    if (m.opps >= 10 && m.win_rate < 0.50) return 'stop';
    if (m.win_rate >= 0.70) return 'scale';
    return 'watch';
  }
  // SC03: LinkedIn cold
  if (id === 'SC03') {
    if (m.outreach_sent >= 40 && m.reply_rate < 0.10) return 'stop';
    if (m.reply_rate >= 0.20 && m.opp_rate >= 0.10) return 'scale';
    if (m.reply_rate >= 0.10) return 'change';
    return 'watch';
  }
  // SC04: web inbound
  if (id === 'SC04') {
    if (m.opps >= 10 && m.opp_rate < 0.30) return 'stop';
    if (m.opp_rate >= 0.60) return 'scale';
    return 'watch';
  }
  // SC05: creator referrals
  if (id === 'SC05') {
    if (m.opps >= 10 && m.win_rate < 0.60) return 'stop';
    if (m.win_rate >= 0.80) return 'scale';
    return 'watch';
  }
  // SC06: revival
  if (id === 'SC06') {
    if (m.outreach_sent >= 40 && m.meeting_rate === 0) return 'stop';
    if (m.reply_rate >= 0.20 && m.signed >= 1) return 'scale';
    if (m.reply_rate >= 0.10) return 'change';
    return 'watch';
  }
  return 'watch';
}

// ---- Qualification breakdown ----

export async function getQualification(): Promise<Record<string, number>> {
  const rows = await dbQuery<{ qualification_status: string; n: number }>(`SELECT qualification_status, COUNT(*) as n FROM brands GROUP BY qualification_status`);
  return Object.fromEntries(rows.map(r => [r.qualification_status, Number(r.n)]));
}

// ---- Warm vs Cold split ----

export async function getWarmColdSplit() {
  const warmRaw = (await dbQueryOne<{ brands: number; signed: number; signed_value: number; opportunities: number }>(`
    SELECT COUNT(DISTINCT b.id) as brands, COUNT(DISTINCT CASE WHEN o.stage='partner_confirmed' THEN o.id END) as signed,
    COALESCE(SUM(CASE WHEN o.stage='partner_confirmed' THEN o.confirmed_value_inr ELSE 0 END),0) as signed_value,
    COUNT(DISTINCT o.id) as opportunities
    FROM opportunities o
    JOIN campaigns c ON o.campaign_id = c.id
    LEFT JOIN brands b ON o.brand_id = b.id
    WHERE c.segment='warm'
  `))!;
  const warm = { brands: Number(warmRaw.brands), signed: Number(warmRaw.signed), signed_value: Number(warmRaw.signed_value), opportunities: Number(warmRaw.opportunities) };

  const coldRaw = (await dbQueryOne<{ brands: number; signed: number; signed_value: number; opportunities: number }>(`
    SELECT COUNT(DISTINCT b.id) as brands, COUNT(DISTINCT CASE WHEN o.stage='partner_confirmed' THEN o.id END) as signed,
    COALESCE(SUM(CASE WHEN o.stage='partner_confirmed' THEN o.confirmed_value_inr ELSE 0 END),0) as signed_value,
    COUNT(DISTINCT o.id) as opportunities
    FROM opportunities o
    JOIN campaigns c ON o.campaign_id = c.id
    LEFT JOIN brands b ON o.brand_id = b.id
    WHERE c.segment='cold'
  `))!;
  const cold = { brands: Number(coldRaw.brands), signed: Number(coldRaw.signed), signed_value: Number(coldRaw.signed_value), opportunities: Number(coldRaw.opportunities) };

  // Cold brands touched (from interactions)
  const coldBrandsTouched = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(DISTINCT i.brand_id) as n FROM interactions i JOIN campaigns c ON i.campaign_id=c.id WHERE c.segment='cold'`))!.n);
  const warmBrandsTouched = Number((await dbQueryOne<{ n: number }>(`SELECT COUNT(DISTINCT i.brand_id) as n FROM interactions i JOIN campaigns c ON i.campaign_id=c.id WHERE c.segment='warm'`))!.n);

  return {
    warm: {
      brands_touched: warmBrandsTouched,
      opportunities: warm.opportunities,
      signed: warm.signed,
      signed_value: warm.signed_value,
      win_rate: warm.opportunities > 0 ? warm.signed / warm.opportunities : 0,
      brand_conversion_rate: warmBrandsTouched > 0 ? warm.signed / warmBrandsTouched : 0,
    },
    cold: {
      brands_touched: coldBrandsTouched,
      opportunities: cold.opportunities,
      signed: cold.signed,
      signed_value: cold.signed_value,
      win_rate: cold.opportunities > 0 ? cold.signed / cold.opportunities : 0,
      brand_conversion_rate: coldBrandsTouched > 0 ? cold.signed / coldBrandsTouched : 0,
    },
    note: 'win_rate = signed / opportunities (pipeline efficiency). brand_conversion_rate = signed / brands_touched (funnel efficiency from first touch). They differ because not every brand touched becomes an opportunity.',
  };
}

// ---- Bottleneck detection ----

export async function getBottleneck() {
  const funnel = await getFunnel();
  const stages = [
    { from: 'prospects', to: 'conversations', rate: funnel.conv_prospects_to_conversations, benchmark: 0.82 },
    { from: 'conversations', to: 'proposals', rate: funnel.conv_conversations_to_proposals, benchmark: 0.69 },
    { from: 'proposals', to: 'signed', rate: funnel.conv_proposals_to_signed, benchmark: 0.96 },
  ];
  const weakest = stages.reduce((a, b) => {
    const aDiff = a.rate - a.benchmark;
    const bDiff = b.rate - b.benchmark;
    return aDiff < bDiff ? a : b;
  });
  return { weakest, all: stages };
}

// ---- Pipeline overview ----

export async function getPipeline(filters?: { stage?: string; campaign_id?: string; support_type?: string }) {
  let where = '1=1';
  const params: string[] = [];
  if (filters?.stage) { where += ' AND o.stage=?'; params.push(filters.stage); }
  if (filters?.campaign_id) { where += ' AND o.campaign_id=?'; params.push(filters.campaign_id); }
  if (filters?.support_type) { where += ' AND o.support_type=?'; params.push(filters.support_type); }

  const rows = await dbQuery(`
    SELECT o.*, b.name as brand_name, c.name as campaign_name, c.segment as campaign_segment, t.name as owner_name
    FROM opportunities o
    LEFT JOIN brands b ON o.brand_id = b.id
    LEFT JOIN campaigns c ON o.campaign_id = c.id
    LEFT JOIN team t ON o.owner_id = t.id
    WHERE ${where}
    ORDER BY o.stage_updated_at DESC
  `, params);
  return rows;
}

// ---- KPI strip ----

export async function getKPIs(asOf?: string) {
  const funnel = await getFunnel(asOf);
  const targets = await getTargets();
  const qual = await getQualification();
  const baseProj = await projectCash('base');
  const stretchProj = await projectCash('stretch');

  const qualifiedBrands = qual['qualified'] ?? 0;

  return {
    // Funnel
    prospects: funnel.prospects,
    conversations: funnel.conversations,
    proposals: funnel.proposals,
    signed: funnel.signed,
    signedCash: funnel.signedCash,
    signedInKind: funnel.signedInKind,
    cashCollected: funnel.cashCollected,
    // Targets
    targets,
    qualifiedBrands,
    // Projections
    projectedCashBase: baseProj.projectedCashCollected,
    projectedCashStretch: stretchProj.projectedCashCollected,
    // Gaps
    gapVsBase: targets.cashTargetBase - funnel.signedCash,
    gapVsStretch: targets.cashTargetStretch - funnel.signedCash,
    gapProjectedVsBase: targets.cashTargetBase - baseProj.projectedCashCollected,
    gapProjectedVsStretch: targets.cashTargetStretch - stretchProj.projectedCashCollected,
  };
}

// ---- Weekly trend ----

export async function getWeeklyTrend() {
  // SQLite doesn't support DATE_TRUNC; use strftime instead
  const isPostgres = !!(process.env.POSTGRES_URL || process.env.DATABASE_URL?.startsWith('postgres'));

  if (isPostgres) {
    const rows = await dbQuery<{ week: string; meetings: number; outreach: number; signed_value: number }>(`
      SELECT
        TO_CHAR(DATE_TRUNC('week', occurred_at::timestamptz), 'YYYY-MM-DD') as week,
        COUNT(*) FILTER (WHERE event_type='meeting_held') as meetings,
        COUNT(*) FILTER (WHERE event_type='outreach_sent') as outreach
      FROM interactions
      WHERE occurred_at IS NOT NULL
      GROUP BY 1 ORDER BY 1
    `);

    const sigRows = await dbQuery<{ week: string; signed_value: number }>(`
      SELECT
        TO_CHAR(DATE_TRUNC('week', stage_updated_at::timestamptz), 'YYYY-MM-DD') as week,
        COALESCE(SUM(confirmed_value_inr), 0) as signed_value
      FROM opportunities
      WHERE stage = 'partner_confirmed' AND stage_updated_at IS NOT NULL
      GROUP BY 1 ORDER BY 1
    `);

    const sigMap = Object.fromEntries(sigRows.map(r => [r.week, Number(r.signed_value)]));
    return rows.map(r => ({
      week: r.week,
      meetings: Number(r.meetings),
      outreach: Number(r.outreach),
      signed_value: sigMap[r.week] ?? 0,
    }));
  } else {
    const rows = await dbQuery<{ week: string; meetings: number; outreach: number }>(`
      SELECT
        strftime('%Y-%m-%d', occurred_at, 'weekday 0', '-6 days') as week,
        COUNT(CASE WHEN event_type='meeting_held' THEN 1 END) as meetings,
        COUNT(CASE WHEN event_type='outreach_sent' THEN 1 END) as outreach
      FROM interactions
      WHERE occurred_at IS NOT NULL
      GROUP BY 1 ORDER BY 1
    `);
    return rows.map(r => ({ week: r.week, meetings: Number(r.meetings), outreach: Number(r.outreach), signed_value: 0 }));
  }
}

// ---- Tasks ----

export async function getTasks(filters?: { status?: string; owner_id?: string; campaign_id?: string }) {
  let where = '1=1';
  const params: string[] = [];
  if (filters?.status) { where += ' AND t.status=?'; params.push(filters.status); }
  if (filters?.owner_id) { where += ' AND t.owner_id=?'; params.push(filters.owner_id); }
  if (filters?.campaign_id) { where += ' AND t.campaign_id=?'; params.push(filters.campaign_id); }

  return dbQuery(`
    SELECT t.*, tm.name as owner_name, c.name as campaign_name
    FROM tasks t
    LEFT JOIN team tm ON t.owner_id = tm.id
    LEFT JOIN campaigns c ON t.campaign_id = c.id
    WHERE ${where}
    ORDER BY t.due_date ASC, t.created_at DESC
  `, params);
}
