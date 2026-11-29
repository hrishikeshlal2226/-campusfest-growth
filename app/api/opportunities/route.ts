import { NextRequest, NextResponse } from 'next/server';
import { dbRun } from '@/lib/db';
import { getPipeline } from '@/lib/metrics';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const stage = searchParams.get('stage') ?? undefined;
  const campaign_id = searchParams.get('campaign_id') ?? undefined;
  const support_type = searchParams.get('support_type') ?? undefined;
  const rows = await getPipeline({ stage, campaign_id, support_type });
  return NextResponse.json(rows);
}

const VALID_STAGES = ['prospecting','contacted','proposal_sent','negotiating','partner_confirmed','lost','withdrawn'];
const VALID_SUPPORT_TYPES = ['cash','in_kind'];

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }); }

  if (!body.name || typeof body.name !== 'string') return NextResponse.json({ error: 'name is required' }, { status: 400 });
  if (!body.brand_id) return NextResponse.json({ error: 'brand_id is required' }, { status: 400 });
  const stage = (body.stage as string) ?? 'prospecting';
  if (!VALID_STAGES.includes(stage)) return NextResponse.json({ error: `stage must be one of: ${VALID_STAGES.join(', ')}` }, { status: 400 });
  const supportType = (body.support_type as string) ?? 'cash';
  if (!VALID_SUPPORT_TYPES.includes(supportType)) return NextResponse.json({ error: 'support_type must be cash or in_kind' }, { status: 400 });
  const proposed = Number(body.proposed_value_inr ?? 0);
  const confirmed = Number(body.confirmed_value_inr ?? 0);
  if (proposed < 0 || confirmed < 0) return NextResponse.json({ error: 'Values cannot be negative' }, { status: 400 });

  try {
    const id = `O${Date.now()}`;
    const now = new Date().toISOString();
    await dbRun(`INSERT INTO opportunities (id,brand_id,campaign_id,name,support_type,stage,proposed_value_inr,confirmed_value_inr,cash_received_inr,owner_id,created_at,stage_updated_at)
      VALUES (?,?,?,?,?,?,?,?,0,?,?,?)`,
      [id, body.brand_id, body.campaign_id ?? null, body.name,
      supportType, stage, proposed, confirmed,
      body.owner_id ?? null, now, now]
    );
    await dbRun(`INSERT INTO opportunity_history (id,opportunity_id,stage,proposed_value_inr,confirmed_value_inr,effective_at)
      VALUES (?,?,?,?,?,?)`, [`OH${Date.now()}`, id, stage, proposed, confirmed, now]);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
