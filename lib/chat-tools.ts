/**
 * Deterministic tool implementations for the AI copilot.
 * The LLM never computes metrics itself — it always calls these functions.
 */
import { getFunnel, getCampaignMetrics, getPipeline, getTargets, projectCash, getWarmColdSplit, getBottleneck, getQualification, getAssumptions, getTasks } from './metrics';
import { dbRun, dbQueryOne } from './db';

export type ToolResult = Record<string, unknown>;

export const TOOL_DEFINITIONS = [
  {
    name: 'get_funnel',
    description: 'Get the full sponsorship funnel: prospects, conversations, proposals, signed, cash. Returns signedCashCount (number of cash-type signed deals) and signedInKindCount separately, plus conversion rates between stages. Use signedCashCount (not signed) when computing average cash deal size.',
    input_schema: {
      type: 'object',
      properties: {
        as_of: { type: 'string', description: 'ISO date string; returns data as of this date. Omit for latest.' },
      },
      required: [],
    },
  },
  {
    name: 'get_campaign_metrics',
    description: 'Get performance metrics for one or all campaigns: reply rate, meeting rate, opp rate, win rate, cost per signed deal, Scale/Change/Stop signal.',
    input_schema: {
      type: 'object',
      properties: {
        campaign_id: { type: 'string', description: 'Campaign id (e.g. SC01). Omit for all campaigns.' },
      },
      required: [],
    },
  },
  {
    name: 'list_opportunities',
    description: 'List pipeline opportunities with optional filters.',
    input_schema: {
      type: 'object',
      properties: {
        stage: { type: 'string', enum: ['prospecting','contacted','proposal_sent','negotiating','partner_confirmed','lost','withdrawn'], description: 'Filter by stage' },
        campaign_id: { type: 'string', description: 'Filter by originating campaign' },
        support_type: { type: 'string', enum: ['cash','in_kind'], description: 'Filter by support type' },
      },
      required: [],
    },
  },
  {
    name: 'get_targets_and_gap',
    description: 'Get the current targets (qualified brands goal, partnerships goal, cash target base and stretch) and the gap between actuals and targets.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'project_cash',
    description: 'Project how much cash will actually be collected, using signed deals plus weighted open pipeline × stage probability × collection rate assumption.',
    input_schema: {
      type: 'object',
      properties: {
        scenario: { type: 'string', enum: ['base','stretch'], description: 'Which scenario to project (base or stretch)' },
      },
      required: [],
    },
  },
  {
    name: 'get_warm_cold_split',
    description: 'Compare warm vs cold channel performance: brands touched, opportunities, signed deals, win rate.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_bottleneck',
    description: 'Identify the weakest funnel stage compared to 2025 benchmarks.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_qualification_breakdown',
    description: 'Get the count of brands by qualification status: qualified, engaged, dormant, unqualified, unreviewed.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'calculate',
    description: 'Safely evaluate an arithmetic expression (e.g. "2000000 * 0.80"). Use for any arithmetic so the working is shown.',
    input_schema: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'A safe arithmetic expression (numbers and operators only)' },
      },
      required: ['expression'],
    },
  },
  {
    name: 'list_tasks',
    description: 'List tasks with optional filters.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['todo','doing','done'] },
        owner_id: { type: 'string' },
      },
      required: [],
    },
  },
  {
    name: 'propose_task',
    description: 'Propose a new task (does NOT create it — the user must confirm via the UI). Creates a pending_action record.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        owner_id: { type: 'string', description: 'Team member id: T01 Riya, T02 Kabir, T03 Meera, T05 Nisha' },
        due_date: { type: 'string', description: 'ISO date string' },
        campaign_id: { type: 'string' },
        priority: { type: 'string', enum: ['low','medium','high'] },
        source_insight: { type: 'string', description: 'The metric or insight that triggered this task suggestion' },
      },
      required: ['title'],
    },
  },
  {
    name: 'propose_update',
    description: 'Propose an update to an existing opportunity (does NOT apply it — user must confirm).',
    input_schema: {
      type: 'object',
      properties: {
        opportunity_id: { type: 'string' },
        stage: { type: 'string' },
        proposed_value_inr: { type: 'number' },
        confirmed_value_inr: { type: 'number' },
      },
      required: ['opportunity_id'],
    },
  },
  {
    name: 'get_assumptions',
    description: 'Get all projection assumptions from the assumptions table: collection rates, stage probabilities, cash targets, avg deal size. Always call this when asked what assumptions are driving a projection.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'compare',
    description: 'Compare two campaigns or channels on a named metric.',
    input_schema: {
      type: 'object',
      properties: {
        a: { type: 'string', description: 'First campaign id or "warm"/"cold"' },
        b: { type: 'string', description: 'Second campaign id or "warm"/"cold"' },
        metric: { type: 'string', description: 'Metric name e.g. win_rate, reply_rate, opp_rate, signed_value' },
      },
      required: ['a', 'b', 'metric'],
    },
  },
] as const;

// Safe arithmetic evaluator — only allows numbers and operators
function safeEval(expr: string): number {
  if (!/^[\d\s.+\-*/()%]+$/.test(expr)) throw new Error('Unsafe expression');
  // eslint-disable-next-line no-new-func
  return Function(`"use strict"; return (${expr})`)() as number;
}

export async function executeTool(name: string, input: Record<string, unknown>): Promise<ToolResult> {
  switch (name) {
    case 'get_funnel':
      return await getFunnel(input.as_of as string | undefined) as unknown as ToolResult;

    case 'get_campaign_metrics':
      return { campaigns: await getCampaignMetrics(input.campaign_id as string | undefined) };

    case 'list_opportunities':
      return { opportunities: await getPipeline({ stage: input.stage as string | undefined, campaign_id: input.campaign_id as string | undefined, support_type: input.support_type as string | undefined }) };

    case 'get_targets_and_gap': {
      const targets = await getTargets();
      const funnel = await getFunnel();
      const qual = await getQualification();
      return {
        targets,
        actuals: {
          qualifiedBrands: qual['qualified'] ?? 0,
          signed: funnel.signed,
          signedCash: funnel.signedCash,
        },
        gaps: {
          qualifiedBrandsGap: targets.qualifiedBrandsGoal - (qual['qualified'] ?? 0),
          partnershipsGap: targets.confirmedPartnershipsGoal - funnel.signed,
          cashGapVsBase: targets.cashTargetBase - funnel.signedCash,
          cashGapVsStretch: targets.cashTargetStretch - funnel.signedCash,
        },
        note: 'Negative gap means the target is already exceeded. qualifiedBrands counts only brands with status=qualified (not all 180 brands).',
      };
    }

    case 'project_cash':
      return await projectCash((input.scenario as 'base' | 'stretch') ?? 'base') as unknown as ToolResult;

    case 'get_warm_cold_split':
      return await getWarmColdSplit() as unknown as ToolResult;

    case 'get_bottleneck':
      return await getBottleneck() as unknown as ToolResult;

    case 'get_qualification_breakdown':
      return await getQualification() as unknown as ToolResult;

    case 'calculate': {
      const expr = input.expression as string;
      try {
        const result = safeEval(expr);
        return { expression: expr, result, formatted: result.toLocaleString('en-IN', { maximumFractionDigits: 2 }) };
      } catch {
        return { expression: expr, error: 'Could not evaluate expression' };
      }
    }

    case 'list_tasks':
      return { tasks: await getTasks({ status: input.status as string | undefined, owner_id: input.owner_id as string | undefined }) };

    case 'propose_task': {
      const id = `PA${Date.now()}`;
      await dbRun(`INSERT INTO pending_actions (id,action_type,payload,description,status) VALUES (?,?,?,?,'pending')`,
        [id, 'create_task', JSON.stringify(input),
        `Create task: "${input.title}" for ${input.owner_id ?? 'unassigned'} due ${input.due_date ?? 'TBD'}`]
      );
      return {
        pending_action_id: id,
        message: 'Task proposal created. The user must confirm in the UI before it is saved.',
        preview: input,
      };
    }

    case 'propose_update': {
      const id = `PA${Date.now()}`;
      const opp = await dbQueryOne<Record<string, unknown>>('SELECT * FROM opportunities WHERE id=?', [input.opportunity_id as string]);
      if (!opp) return { error: `Opportunity ${input.opportunity_id} not found` };
      await dbRun(`INSERT INTO pending_actions (id,action_type,payload,description,status) VALUES (?,?,?,?,'pending')`,
        [id, 'update_opportunity', JSON.stringify(input),
        `Update opportunity ${input.opportunity_id}: ${JSON.stringify(input)}`]
      );
      return {
        pending_action_id: id,
        message: 'Update proposal created. The user must confirm in the UI before it is applied.',
        current: opp,
        proposed_changes: input,
      };
    }

    case 'compare': {
      const a = input.a as string;
      const b = input.b as string;
      const metric = input.metric as string;

      const getVal = async (target: string) => {
        if (target === 'warm' || target === 'cold') {
          const split = await getWarmColdSplit();
          const data = split[target as 'warm' | 'cold'];
          return (data as Record<string, unknown>)[metric] ?? null;
        }
        const mlist = await getCampaignMetrics(target);
        if (!mlist.length) return null;
        return (mlist[0] as unknown as Record<string, unknown>)[metric] ?? null;
      };

      const [aVal, bVal] = await Promise.all([getVal(a), getVal(b)]);
      return {
        comparison: { [a]: aVal, [b]: bVal },
        metric,
        note: `Comparing ${metric} between ${a} and ${b}`,
      };
    }

    case 'get_assumptions': {
      const a = await getAssumptions();
      return {
        assumptions: a,
        note: 'All values marked [A] in chatbot responses. The dataset has no spend, receipt or city data — collection rates and projections are model assumptions, not observations.',
      };
    }

    // suppress unused import warning
    case '__getAssumptions__':
      return await getAssumptions() as unknown as ToolResult;

    default:
      return { error: `Unknown tool: ${name}` };
  }
}
