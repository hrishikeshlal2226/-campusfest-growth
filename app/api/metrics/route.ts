import { NextRequest, NextResponse } from 'next/server';
import { getKPIs, getFunnel, getCampaignMetrics, projectCash, getWarmColdSplit, getBottleneck, getQualification, getAssumptions, getTargets, getWeeklyTrend } from '@/lib/metrics';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const type = searchParams.get('type') ?? 'all';
    const asOf = searchParams.get('asOf') ?? undefined;
    const scenario = (searchParams.get('scenario') ?? 'base') as 'base' | 'stretch';
    const campaignId = searchParams.get('campaign_id') ?? undefined;

    switch (type) {
      case 'kpis': return NextResponse.json(await getKPIs(asOf));
      case 'funnel': return NextResponse.json(await getFunnel(asOf));
      case 'campaigns': return NextResponse.json(await getCampaignMetrics(campaignId));
      case 'projection': return NextResponse.json(await projectCash(scenario));
      case 'split': return NextResponse.json(await getWarmColdSplit());
      case 'bottleneck': return NextResponse.json(await getBottleneck());
      case 'qualification': return NextResponse.json(await getQualification());
      case 'targets': return NextResponse.json(await getTargets());
      case 'assumptions': return NextResponse.json(await getAssumptions());
      case 'weekly': return NextResponse.json(await getWeeklyTrend());
      default:
        return NextResponse.json({
          kpis: await getKPIs(asOf),
          funnel: await getFunnel(asOf),
          campaigns: await getCampaignMetrics(),
          split: await getWarmColdSplit(),
          bottleneck: await getBottleneck(),
          qualification: await getQualification(),
        });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
