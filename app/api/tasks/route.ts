import { NextRequest, NextResponse } from 'next/server';
import { dbRun } from '@/lib/db';
import { getTasks } from '@/lib/metrics';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const status = searchParams.get('status') ?? undefined;
  const owner_id = searchParams.get('owner_id') ?? undefined;
  const campaign_id = searchParams.get('campaign_id') ?? undefined;
  return NextResponse.json(await getTasks({ status, owner_id, campaign_id }));
}

const VALID_STATUSES = ['todo','doing','done'];

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }); }

  if (!body.title || typeof body.title !== 'string' || !body.title.trim()) {
    return NextResponse.json({ error: 'title is required' }, { status: 400 });
  }
  const status = (body.status as string) ?? 'todo';
  if (!VALID_STATUSES.includes(status)) return NextResponse.json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` }, { status: 400 });

  try {
    const id = `T${Date.now()}`;
    const now = new Date().toISOString();
    await dbRun(`INSERT INTO tasks (id,title,description,campaign_id,opportunity_id,owner_id,due_date,status,priority,created_by,source_insight,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, (body.title as string).trim(), body.description ?? null, body.campaign_id ?? null,
      body.opportunity_id ?? null, body.owner_id ?? null,
      body.due_date ?? null, status,
      body.priority ?? 'medium', body.created_by ?? 'user',
      body.source_insight ?? null, now]
    );
    return NextResponse.json({ id }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
