import { NextRequest, NextResponse } from 'next/server';
import { dbQuery, dbRun } from '@/lib/db';

export async function GET() {
  return NextResponse.json(await dbQuery('SELECT * FROM assumptions ORDER BY key'));
}

export async function PATCH(req: NextRequest) {
  const body = await req.json() as { key: string; value: number; note?: string }[];
  for (const row of body) {
    await dbRun(
      `INSERT INTO assumptions (key, value, note) VALUES (?,?,?)
       ON CONFLICT (key) DO UPDATE SET value=excluded.value, note=excluded.note`,
      [row.key, row.value, row.note ?? null]
    );
  }
  return NextResponse.json({ ok: true });
}
