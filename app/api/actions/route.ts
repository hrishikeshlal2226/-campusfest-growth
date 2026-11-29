import { NextRequest, NextResponse } from 'next/server';
import { dbQuery, dbRun } from '@/lib/db';

export async function GET() {
  return NextResponse.json(await dbQuery(`SELECT * FROM pending_actions WHERE status='pending' ORDER BY created_at DESC`));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const id = `PA${Date.now()}`;
  await dbRun(`INSERT INTO pending_actions (id,action_type,payload,description,status) VALUES (?,?,?,?,'pending')`,
    [id, body.action_type, JSON.stringify(body.payload), body.description ?? null]);
  return NextResponse.json({ id }, { status: 201 });
}
