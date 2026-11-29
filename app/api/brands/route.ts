import { NextRequest, NextResponse } from 'next/server';
import { dbQuery, dbRun } from '@/lib/db';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const q = searchParams.get('q');
  if (q) return NextResponse.json(await dbQuery(`SELECT id,name,industry,qualification_status FROM brands WHERE name LIKE ? LIMIT 20`, [`%${q}%`]));
  return NextResponse.json(await dbQuery(`SELECT id,name,industry,qualification_status,owner_id FROM brands ORDER BY name LIMIT 200`));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const id = `B${Date.now()}`;
  await dbRun(`INSERT INTO brands (id,name,industry,owner_id,qualification_status) VALUES (?,?,?,?,?)`,
    [id, body.name, body.industry ?? null, body.owner_id ?? null, body.qualification_status ?? 'unreviewed']);
  return NextResponse.json({ id }, { status: 201 });
}
