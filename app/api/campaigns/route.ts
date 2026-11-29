import { NextRequest, NextResponse } from 'next/server';
import { dbQuery, dbRun } from '@/lib/db';

export async function GET() {
  const rows = await dbQuery(`SELECT c.*, t.name as owner_name FROM campaigns c LEFT JOIN team t ON c.owner_id=t.id ORDER BY c.id`);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const id = `C${Date.now()}`;
  await dbRun(`INSERT INTO campaigns (id,name,channel,segment,owner_id,objective,budget_inr,planned_start,planned_end,status,idea_rank,scale_rule,change_rule,stop_rule) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, body.name, body.channel ?? 'email', body.segment ?? 'cold', body.owner_id ?? null, body.objective ?? null, body.budget_inr ?? 0, body.planned_start ?? null, body.planned_end ?? null, body.status ?? 'active', body.idea_rank ?? null, body.scale_rule ?? null, body.change_rule ?? null, body.stop_rule ?? null]);
  return NextResponse.json({ id }, { status: 201 });
}
