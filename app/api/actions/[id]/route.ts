import { NextRequest, NextResponse } from 'next/server';
import { dbQueryOne, dbRun } from '@/lib/db';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (!body.decision) return NextResponse.json({ error: 'decision (confirm|reject) is required' }, { status: 400 });
  const action = await dbQueryOne<{ action_type: string; payload: string }>('SELECT * FROM pending_actions WHERE id=?', [id]);
  if (!action) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  if (body.decision === 'confirm') {
    const payload = JSON.parse(action.payload);
    // Execute the action
    if (action.action_type === 'create_task') {
      const tid = `T${Date.now()}`;
      const now = new Date().toISOString();
      await dbRun(`INSERT INTO tasks (id,title,description,campaign_id,opportunity_id,owner_id,due_date,status,priority,created_by,source_insight,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [tid, payload.title, payload.description ?? null, payload.campaign_id ?? null,
        payload.opportunity_id ?? null, payload.owner_id ?? null,
        payload.due_date ?? null, 'todo', payload.priority ?? 'medium',
        'ai', payload.source_insight ?? null, now]
      );
    } else if (action.action_type === 'update_opportunity') {
      const allowed = ['stage','proposed_value_inr','confirmed_value_inr','cash_received_inr'];
      const fields = Object.keys(payload).filter(k => allowed.includes(k) && k !== 'id');
      if (fields.length) {
        await dbRun(`UPDATE opportunities SET ${fields.map(f => `${f}=?`).join(',')} WHERE id=?`, [...fields.map(f => payload[f]), payload.id]);
        const now = new Date().toISOString();
        const current = await dbQueryOne<{ stage: string; proposed_value_inr: number; confirmed_value_inr: number }>('SELECT stage, proposed_value_inr, confirmed_value_inr FROM opportunities WHERE id=?', [payload.id]);
        if (current) {
          await dbRun(`INSERT INTO opportunity_history (id,opportunity_id,stage,proposed_value_inr,confirmed_value_inr,effective_at) VALUES (?,?,?,?,?,?)`,
            [`OH${Date.now()}`, payload.id, current.stage, current.proposed_value_inr, current.confirmed_value_inr, now]
          );
        }
      }
    }
    await dbRun(`UPDATE pending_actions SET status='confirmed' WHERE id=?`, [id]);
    return NextResponse.json({ ok: true, executed: action.action_type });
  }

  if (body.decision === 'reject') {
    await dbRun(`UPDATE pending_actions SET status='rejected' WHERE id=?`, [id]);
    return NextResponse.json({ ok: true, executed: null });
  }

  return NextResponse.json({ error: 'Invalid decision' }, { status: 400 });
}
