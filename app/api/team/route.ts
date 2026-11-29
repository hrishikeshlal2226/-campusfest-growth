import { NextResponse } from 'next/server';
import { dbQuery } from '@/lib/db';

export async function GET() {
  return NextResponse.json(await dbQuery('SELECT * FROM team ORDER BY name'));
}
