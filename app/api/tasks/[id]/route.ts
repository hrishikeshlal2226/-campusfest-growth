import { NextRequest, NextResponse } from 'next/server';
import { dbQueryOne, dbRun } from '@/lib/db';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exists = await dbQueryOne('SELECT id FROM tasks WHERE id=?', [id]);
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await req.json();
  const allowed = ['title','description','campaign_id','opportunity_id','owner_id','due_date','status','priority'];
  const fields = Object.keys(body).filter(k => allowed.includes(k));
  if (!fields.length) return NextResponse.json({ error: 'No valid fields' }, { status: 400 });
  await dbRun(`UPDATE tasks SET ${fields.map(f => `${f}=?`).join(',')} WHERE id=?`, [...fields.map(f => body[f]), id]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exists = await dbQueryOne('SELECT id FROM tasks WHERE id=?', [id]);
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await dbRun('DELETE FROM tasks WHERE id=?', [id]);
  return NextResponse.json({ ok: true });
}
