import { NextRequest, NextResponse } from 'next/server';
import { dbQueryOne, dbRun } from '@/lib/db';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await dbQueryOne('SELECT c.*, t.name as owner_name FROM campaigns c LEFT JOIN team t ON c.owner_id=t.id WHERE c.id=?', [id]);
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(row);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exists = await dbQueryOne('SELECT id FROM campaigns WHERE id=?', [id]);
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await req.json();
  const allowed = ['name','channel','segment','owner_id','objective','budget_inr','planned_start','planned_end','status','idea_rank','scale_rule','change_rule','stop_rule'];
  const fields = Object.keys(body).filter(k => allowed.includes(k));
  if (fields.length === 0) return NextResponse.json({ error: 'No valid fields' }, { status: 400 });
  const sql = `UPDATE campaigns SET ${fields.map(f => `${f}=?`).join(',')} WHERE id=?`;
  await dbRun(sql, [...fields.map(f => body[f]), id]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exists = await dbQueryOne('SELECT id FROM campaigns WHERE id=?', [id]);
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await dbRun('DELETE FROM campaigns WHERE id=?', [id]);
  return NextResponse.json({ ok: true });
}
