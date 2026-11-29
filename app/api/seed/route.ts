import { NextRequest, NextResponse } from 'next/server';
import { resetDb } from '@/lib/db';
import { execSync } from 'child_process';
import path from 'path';

export async function POST(req: NextRequest) {
  // Require SEED_SECRET token to prevent unauthorized data wipes
  const secret = process.env.SEED_SECRET;
  if (secret) {
    const auth = req.headers.get('x-seed-secret') ?? '';
    if (auth !== secret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }
  try {
    const dbUrl = process.env.DATABASE_URL ?? '';
    if (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')) {
      // For Postgres: run seed script directly
      execSync('npx tsx scripts/seed.ts', { cwd: path.join(process.cwd()), env: { ...process.env }, timeout: 60000 });
    } else {
      // SQLite: delete file first, then reseed
      resetDb();
      execSync('npx tsx scripts/seed.ts', { cwd: path.join(process.cwd()), env: { ...process.env }, timeout: 30000 });
    }
    return NextResponse.json({ ok: true, message: 'Database reset and re-seeded from seed.json' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
