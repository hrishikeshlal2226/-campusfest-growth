import { NextRequest, NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, dbRun } from '@/lib/db';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await dbQueryOne(`SELECT o.*, b.name as brand_name, c.name as campaign_name, t.name as owner_name FROM opportunities o LEFT JOIN brands b ON o.brand_id=b.id LEFT JOIN campaigns c ON o.campaign_id=c.id LEFT JOIN team t ON o.owner_id=t.id WHERE o.id=?`, [id]);
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const history = await dbQuery('SELECT * FROM opportunity_history WHERE opportunity_id=? ORDER BY effective_at', [id]);
  return NextResponse.json({ ...row as object, history });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exists = await dbQueryOne('SELECT id FROM opportunities WHERE id=?', [id]);
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await req.json();
  const now = new Date().toISOString();

  const allowed = ['stage','proposed_value_inr','confirmed_value_inr','cash_received_inr','cash_due_date','support_type','owner_id','name'];
  const fields = Object.keys(body).filter(k => allowed.includes(k));
  if (fields.length === 0) return NextResponse.json({ error: 'No valid fields' }, { status: 400 });

  if (fields.includes('stage')) fields.push('stage_updated_at');
  const sql = `UPDATE opportunities SET ${fields.map(f => f === 'stage_updated_at' ? 'stage_updated_at=?' : `${f}=?`).join(',')} WHERE id=?`;
  const vals = fields.map(f => f === 'stage_updated_at' ? now : body[f]);
  await dbRun(sql, [...vals, id]);

  // Append history on any edit
  const current = await dbQueryOne<{ stage: string; proposed_value_inr: number; confirmed_value_inr: number }>('SELECT stage, proposed_value_inr, confirmed_value_inr FROM opportunities WHERE id=?', [id]);
  if (current) {
    await dbRun(`INSERT INTO opportunity_history (id,opportunity_id,stage,proposed_value_inr,confirmed_value_inr,effective_at) VALUES (?,?,?,?,?,?)`,
      [`OH${Date.now()}`, id, current.stage, current.proposed_value_inr, current.confirmed_value_inr, now]
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await dbRun('DELETE FROM opportunity_history WHERE opportunity_id=?', [id]);
  await dbRun('DELETE FROM opportunities WHERE id=?', [id]);
  return NextResponse.json({ ok: true });
}
