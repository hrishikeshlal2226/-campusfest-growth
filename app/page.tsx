'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend, CartesianGrid } from 'recharts';
import { ArrowDown, Megaphone, RefreshCw, RotateCcw, TriangleAlert } from 'lucide-react';
import { api, errorMessage, fmtINR as fmt, pct, toast, useDataChanged, useLoader, emitDataChanged } from '@/components/client';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBanner, PageHeader, Progress, Segmented, SEGMENT_TONE, SIGNAL_TONE, Skeleton, cx, td, th, useConfirm } from '@/components/ui';

interface KPIs {
  prospects: number; conversations: number; proposals: number;
  signed: number; signedCash: number; signedInKind: number; cashCollected: number;
  qualifiedBrands: number;
  targets: { qualifiedBrandsGoal: number; confirmedPartnershipsGoal: number; cashTargetBase: number; cashTargetStretch: number };
  projectedCashBase: number; projectedCashStretch: number;
}

interface Campaign {
  campaign_id: string; campaign_name: string; channel: string; segment: string; status: string;
  brands_touched: number; outreach_sent: number; replied: number; meetings_held: number;
  opportunities_opened: number; signed: number; signed_value: number;
  reply_rate: number; meeting_rate: number; win_rate: number;
  signal: 'scale' | 'change' | 'stop' | 'watch';
  budget_inr: number;
}

interface Bottleneck {
  weakest: { from: string; to: string; rate: number; benchmark: number };
}

interface SegmentStats { brands_touched: number; opportunities: number; signed: number; signed_value: number; win_rate: number; brand_conversion_rate: number }
interface WarmColdSplit { warm: SegmentStats; cold: SegmentStats }

type Qualification = Record<string, number>;

interface WeeklyTrend {
  week: string;
  meetings: number;
  outreach: number;
  signed_value: number;
}

interface DashboardData {
  kpis: KPIs; campaigns: Campaign[]; bottleneck: Bottleneck | null; qual: Qualification; split: WarmColdSplit | null; weekly: WeeklyTrend[];
}

const C = {
  forest: '#263A31', champagne: '#C5AE7C', champagneDeep: '#8C7647', stone: '#D2C9B8', muted: '#85877F', line: '#E3DCCF', info: '#718FA8',
};
const axisTick = { fontSize: 11, fill: C.muted };
const tooltipStyle = {
  background: 'rgba(251,250,246,.94)', border: `1px solid ${C.line}`, borderRadius: 10, fontSize: 12,
  boxShadow: '0 12px 32px -14px rgba(23,27,26,.28)', backdropFilter: 'blur(16px)', color: '#171B1A', padding: '8px 12px',
};

async function loadDashboard(asOf: string): Promise<DashboardData> {
  const qs = asOf ? `&asOf=${asOf}` : '';
  const [kpis, campaigns, bottleneck, qual, split, weekly] = await Promise.all([
    api<KPIs>(`/api/metrics?type=kpis${qs}`),
    api<Campaign[]>('/api/metrics?type=campaigns'),
    api<Bottleneck>('/api/metrics?type=bottleneck'),
    api<Qualification>('/api/metrics?type=qualification'),
    api<WarmColdSplit>('/api/metrics?type=split'),
    api<WeeklyTrend[]>('/api/metrics?type=weekly'),
  ]);
  return {
    kpis,
    campaigns: Array.isArray(campaigns) ? campaigns : [],
    bottleneck: bottleneck?.weakest ? bottleneck : null,
    qual: qual ?? {},
    split: split?.warm && split?.cold ? split : null,
    weekly: Array.isArray(weekly) ? weekly : [],
  };
}

export default function Dashboard() {
  const [asOf, setAsOf] = useState('');
  const [scenario, setScenario] = useState<'base' | 'stretch'>('base');
  const [resetting, setResetting] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  const { data, error, loading, initialLoading, reload } = useLoader(() => loadDashboard(asOf), [asOf]);
  useDataChanged(reload);

  const kpis = data?.kpis ?? null;
  const campaigns = data?.campaigns ?? [];
  const bottleneck = data?.bottleneck ?? null;
  const qual = data?.qual ?? {};
  const split = data?.split ?? null;
  const weekly = data?.weekly ?? [];

  const resetData = async () => {
    const ok = await confirm({
      title: 'Reset all data to original seed?',
      description: 'Every campaign, deal, task and assumption edit will be replaced with the original seed data. This cannot be undone.',
      confirmLabel: 'Reset data',
      destructive: true,
    });
    if (!ok) return;
    setResetting(true);
    try {
      const seedSecret = process.env.NEXT_PUBLIC_SEED_SECRET ?? '';
      await api('/api/seed', { method: 'POST', headers: seedSecret ? { 'x-seed-secret': seedSecret } : {} });
      toast('Data reset to the original seed');
      emitDataChanged();
    } catch (e) {
      toast(`Reset failed: ${errorMessage(e)}`, 'error');
    } finally {
      setResetting(false);
      reload();
    }
  };

  const funnelData = kpis ? [
    { name: 'Prospects', value: kpis.prospects },
    { name: 'Conversations', value: kpis.conversations },
    { name: 'Proposals', value: kpis.proposals },
    { name: 'Signed', value: kpis.signed },
  ] : [];

  const proj = scenario === 'base' ? kpis?.projectedCashBase : kpis?.projectedCashStretch;
  const target = scenario === 'base' ? kpis?.targets?.cashTargetBase : kpis?.targets?.cashTargetStretch;
  const signedCash = kpis?.signedCash ?? 0;
  const qualTotal = Object.values(qual).reduce((a, b) => a + Number(b), 0);

  const stats: { label: string; value: string; sub?: React.ReactNode; pct?: number }[] = [
    { label: `Projected · ${scenario}`, value: fmt(proj ?? 0), sub: 'assumption-based', pct: target ? (proj ?? 0) / target : undefined },
    { label: 'Cash target', value: fmt(target ?? 0), sub: <span className="capitalize">{scenario}</span> },
    { label: 'Gap to target', value: fmt(Math.abs((target ?? 0) - signedCash)), sub: (target ?? 0) > signedCash ? <span className="text-critical-ink">behind</span> : <span className="text-success-ink">ahead</span> },
    { label: 'Deals signed', value: String(kpis?.signed ?? 0), sub: `goal ${kpis?.targets?.confirmedPartnershipsGoal ?? 28}`, pct: kpis?.targets ? kpis.signed / kpis.targets.confirmedPartnershipsGoal : undefined },
    {
      label: 'Qualified brands', value: String(kpis?.qualifiedBrands ?? 0),
      sub: (kpis?.targets && kpis.qualifiedBrands >= kpis.targets.qualifiedBrandsGoal) ? <span className="text-success-ink">✓ goal {kpis.targets.qualifiedBrandsGoal} exceeded</span> : `goal ${kpis?.targets?.qualifiedBrandsGoal ?? 55}`,
      pct: kpis?.targets ? Math.min(1, (kpis.qualifiedBrands ?? 0) / kpis.targets.qualifiedBrandsGoal) : undefined,
    },
    { label: 'Cash collected', value: fmt(kpis?.cashCollected ?? 0), sub: 'manual entry required' },
  ];

  return (
    <Shell>
      {confirmDialog}
      <div className="mx-auto max-w-[1280px] space-y-6">
        <PageHeader
          eyebrow="Sponsorship pipeline"
          title="Dashboard"
          description="CampusFest 2025 · live from the pipeline database"
          actions={<>
            <Segmented label="Cash scenario" value={scenario} onChange={setScenario} options={[{ value: 'base', label: 'Base' }, { value: 'stretch', label: 'Stretch' }]} />
            <label className="flex h-8 items-center gap-2 rounded-lg border border-line bg-white pl-2.5 pr-1 text-xs text-muted shadow-[0_1px_1px_rgba(23,27,26,.04)]" title="Applies to the KPI cards and funnel">
              <span className="whitespace-nowrap">KPIs as of</span>
              <input type="date" value={asOf} onChange={e => setAsOf(e.target.value)} className="h-6 bg-transparent text-xs text-obsidian tnum focus:outline-none" aria-label="KPIs as of date" />
            </label>
            <Button size="sm" onClick={reload} loading={loading && !initialLoading} icon={<RefreshCw className="size-3.5" />}>Refresh</Button>
            <Button size="sm" variant="danger" onClick={resetData} loading={resetting} icon={<RotateCcw className="size-3.5" />}>
              {resetting ? 'Resetting…' : 'Reset to original'}
            </Button>
          </>}
        />

        {error && <ErrorBanner message={error} onRetry={reload} />}

        {/* Bottleneck */}
        {bottleneck && (
          <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-white px-4 py-3 shadow-card">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-warning/15">
              <TriangleAlert className="size-3.5 text-warning-ink" aria-hidden />
            </span>
            <div className="text-[13px] leading-relaxed">
              <span className="font-semibold text-warning-ink">Bottleneck · </span>
              <span className="text-graphite">
                <span className="font-medium text-obsidian">{bottleneck.weakest.from} → {bottleneck.weakest.to}</span>: <span className="tnum font-medium text-obsidian">{pct(bottleneck.weakest.rate)}</span> actual vs <span className="tnum">{pct(bottleneck.weakest.benchmark)}</span> 2025 benchmark
              </span>
            </div>
          </div>
        )}

        {/* KPI strip */}
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {/* Hero: signed cash on a dark surface */}
          <div className="relative col-span-2 overflow-hidden rounded-xl bg-obsidian p-5 text-ivory shadow-lift">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_120%_at_100%_0%,rgba(38,58,49,.9),transparent_65%)]" aria-hidden />
            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-ivory/55">Signed cash</div>
                {target ? <div className="text-[11px] text-ivory/45 tnum">{pct(signedCash / target)} of {scenario} target</div> : null}
              </div>
              {initialLoading ? <Skeleton className="mt-3 h-9 w-40 bg-white/10" /> : (
                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-[36px] font-semibold leading-none tracking-[-0.03em] tnum">{fmt(signedCash)}</span>
                  <span className="text-[13px] text-champagne tnum">+{fmt(kpis?.signedInKind ?? 0)} in-kind</span>
                </div>
              )}
              <Progress tone="champagne" value={target ? signedCash / target : 0} className="mt-5" />
              <div className="mt-2 flex justify-between text-[11px] text-ivory/40 tnum">
                <span>₹0</span><span>{fmt(target ?? 0)} target</span>
              </div>
            </div>
          </div>

          {stats.map(k => (
            <Card key={k.label} as="div" className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{k.label}</div>
              {initialLoading ? <Skeleton className="mt-2.5 h-7 w-20" /> : (
                <div className="mt-1.5 text-[24px] font-semibold leading-tight tracking-[-0.025em] text-obsidian tnum">{k.value}</div>
              )}
              {k.sub && !initialLoading && <div className="mt-0.5 text-xs text-muted">{k.sub}</div>}
              {k.pct !== undefined && (
                <div className="mt-3 flex items-center gap-2">
                  <Progress value={k.pct} className="flex-1" />
                  <span className="text-[11px] text-muted tnum">{pct(k.pct)}</span>
                </div>
              )}
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Funnel */}
          <Card>
            <CardHeader title="Pipeline funnel" description={asOf ? `As of ${asOf}` : 'Brand-level, all time'} />
            <div className="px-5 pb-5">
              {initialLoading ? <div className="space-y-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-6" />)}</div> : funnelData.map((d, i) => {
                const prevVal = i > 0 ? funnelData[i - 1].value : d.value;
                const convRate = prevVal > 0 ? d.value / prevVal : 1;
                const widthPct = funnelData[0].value > 0 ? (d.value / funnelData[0].value) * 100 : 0;
                return (
                  <div key={d.name}>
                    {i > 0 && (
                      <div className="flex items-center gap-3 py-1">
                        <div className="w-28 shrink-0" />
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted tnum"><ArrowDown className="size-3" aria-hidden />{pct(convRate)}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="w-28 shrink-0 text-right text-xs text-graphite">{d.name}</div>
                      <div className="h-7 flex-1 overflow-hidden rounded-md bg-stone/50">
                        <div
                          className="flex h-full items-center justify-end rounded-md pr-2 transition-[width] duration-500 ease-out"
                          style={{ width: `${widthPct}%`, minWidth: d.value > 0 ? '2.25rem' : '0', background: `rgba(38,58,49,${1 - i * 0.16})` }}
                        >
                          <span className="text-xs font-semibold text-ivory tnum">{d.value}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Qualification */}
          <Card>
            <CardHeader title="Brand qualification" description={`${qualTotal} brands in the database`} />
            <div className="space-y-3 px-5 pb-5">
              {[
                { key: 'qualified', label: 'Qualified', color: 'bg-success' },
                { key: 'engaged', label: 'Engaged', color: 'bg-info' },
                { key: 'dormant', label: 'Dormant', color: 'bg-warning' },
                { key: 'unqualified', label: 'Unqualified', color: 'bg-critical' },
                { key: 'unreviewed', label: 'Unreviewed', color: 'bg-muted/60' },
              ].map(({ key, label, color }) => {
                const v = Number(qual[key] ?? 0);
                const total = qualTotal || 1;
                return (
                  <div key={key} className="flex items-center gap-3">
                    <div className="flex w-24 shrink-0 items-center justify-end gap-2 text-xs text-graphite">
                      {label}
                      <span className={cx('size-1.5 rounded-full', color)} aria-hidden />
                    </div>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone/60">
                      <div className={cx('h-full rounded-full transition-[width] duration-500 ease-out', color)} style={{ width: `${(v / total) * 100}%` }} />
                    </div>
                    <div className="w-14 text-right text-xs tnum"><span className="font-medium text-obsidian">{v}</span> <span className="text-muted">{qualTotal ? `${Math.round((v / total) * 100)}%` : ''}</span></div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Warm vs Cold split */}
        {split && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(['warm', 'cold'] as const).map(seg => {
              const d = split[seg];
              const rateTone = (v: number, good: number) => v >= good ? 'text-success-ink' : v > 0 ? 'text-warning-ink' : 'text-muted';
              return (
                <Card key={seg} className="@container">
                  <CardHeader
                    title={<span className="capitalize">{seg} channel</span>}
                    description={seg === 'warm' ? 'Introductions, referrals and inbound interest' : 'Outbound email, LinkedIn and revival'}
                    action={<Badge tone={SEGMENT_TONE[seg]} dot>{seg}</Badge>}
                  />
                  <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl border-t border-line bg-line @md:grid-cols-3">
                    {[
                      { label: 'Brands touched', value: d.brands_touched, cls: 'text-obsidian' },
                      { label: 'Opportunities', value: d.opportunities, cls: 'text-obsidian' },
                      { label: 'Signed', value: d.signed, cls: d.signed > 0 ? 'text-success-ink' : 'text-muted' },
                      { label: 'Signed value', value: fmt(d.signed_value), cls: d.signed_value > 0 ? 'text-success-ink' : 'text-muted' },
                      { label: 'Win rate', hint: 'signed / opps', value: pct(d.win_rate), cls: rateTone(d.win_rate, 0.9) },
                      { label: 'Brand conv.', hint: 'signed / touched', value: pct(d.brand_conversion_rate), cls: rateTone(d.brand_conversion_rate, 0.5) },
                    ].map(s => (
                      <div key={s.label} className="bg-white px-5 py-3.5">
                        <dt className="text-[11px] text-muted">{s.label}{s.hint && <span className="block text-[10px] text-muted/75">{s.hint}</span>}</dt>
                        <dd className={cx('mt-0.5 text-[17px] font-semibold tracking-[-0.015em] tnum', s.cls)}>{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              );
            })}
          </div>
        )}

        {/* Campaign table */}
        <Card className="overflow-hidden">
          <CardHeader
            title="Campaign performance"
            description="Signal is derived from each campaign's scale / change / stop rules"
            action={<div className="hidden items-center gap-1.5 sm:flex">{(['scale', 'change', 'stop'] as const).map(s => <Badge key={s} tone={SIGNAL_TONE[s]} dot className="capitalize">{s}</Badge>)}</div>}
          />
          <div className="overflow-x-auto border-t border-line">
            {initialLoading ? (
              <div className="space-y-2 p-5">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-9" />)}</div>
            ) : campaigns.length === 0 ? (
              <EmptyState icon={<Megaphone className="size-4" />} title="No campaign metrics yet" description="Create a campaign and log outreach to see performance here." />
            ) : (
              <table className="w-full min-w-[920px] text-[13px]">
                <thead className="bg-paper">
                  <tr className="border-b border-line text-right">
                    <th className={cx(th, 'pl-5 text-left')}>Campaign</th>
                    <th className={cx(th, 'text-center')}>Seg</th>
                    <th className={th}>Touched</th>
                    <th className={th}>Sends</th>
                    <th className={th}>Reply %</th>
                    <th className={th}>Meet %</th>
                    <th className={th}>Opps</th>
                    <th className={th}>Signed</th>
                    <th className={th}>Win %</th>
                    <th className={th}>Value</th>
                    <th className={cx(th, 'pr-5 text-center')}>Signal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {campaigns.map(c => (
                    <tr key={c.campaign_id} className="transition-colors hover:bg-paper">
                      <td className={cx(td, 'pl-5')}>
                        <div className="font-medium text-obsidian">{c.campaign_name}</div>
                        <div className="text-xs text-muted">{c.channel}</div>
                      </td>
                      <td className={cx(td, 'text-center')}><Badge tone={SEGMENT_TONE[c.segment] ?? 'neutral'}>{c.segment}</Badge></td>
                      <td className={cx(td, 'text-right tnum text-obsidian')}>{c.brands_touched}</td>
                      <td className={cx(td, 'text-right tnum text-graphite')}>{c.outreach_sent || '—'}</td>
                      <td className={cx(td, 'text-right tnum text-graphite')}>{c.outreach_sent > 0 ? pct(c.reply_rate) : '—'}</td>
                      <td className={cx(td, 'text-right tnum text-graphite')}>{pct(c.meeting_rate)}</td>
                      <td className={cx(td, 'text-right tnum text-obsidian')}>{c.opportunities_opened}</td>
                      <td className={cx(td, 'text-right tnum font-semibold text-obsidian')}>{c.signed}</td>
                      <td className={cx(td, 'text-right tnum text-graphite')}>{c.opportunities_opened > 0 ? pct(c.win_rate) : '—'}</td>
                      <td className={cx(td, 'text-right tnum font-medium text-success-ink')}>{fmt(c.signed_value)}</td>
                      <td className={cx(td, 'pr-5 text-center')}><Badge tone={SIGNAL_TONE[c.signal] ?? 'neutral'} className="uppercase tracking-[0.06em]">{c.signal}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Projection chart */}
          <Card>
            <CardHeader title="Cash — signed vs projected vs targets" description="Collection rate 80% (base) / 90% (stretch) of signed cash [A]" />
            <div className="h-56 px-3 pb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart margin={{ top: 8, right: 8, left: 0, bottom: 0 }} data={[
                  { name: 'Signed (actual)', value: kpis?.signedCash ?? 0 },
                  { name: 'Proj. base', value: kpis?.projectedCashBase ?? 0 },
                  { name: 'Target base', value: kpis?.targets?.cashTargetBase ?? 0 },
                  { name: 'Proj. stretch', value: kpis?.projectedCashStretch ?? 0 },
                  { name: 'Target stretch', value: kpis?.targets?.cashTargetStretch ?? 0 },
                ]}>
                  <CartesianGrid vertical={false} stroke={C.line} strokeDasharray="0" />
                  <XAxis dataKey="name" tick={axisTick} tickLine={false} axisLine={{ stroke: C.line }} interval={0} />
                  <YAxis tickFormatter={v => `₹${(v / 100000).toFixed(0)}L`} tick={axisTick} tickLine={false} axisLine={false} width={44} />
                  <Tooltip cursor={{ fill: 'rgba(230,224,213,.45)' }} formatter={(v: unknown) => typeof v === 'number' ? fmt(v) : String(v)} contentStyle={tooltipStyle} labelStyle={{ color: C.muted, marginBottom: 2 }} />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={56}>
                    {[0, 1, 2, 3, 4].map(i => <Cell key={i} fill={[C.forest, C.champagne, C.stone, C.champagne, C.stone][i]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Weekly trend */}
          <Card>
            <CardHeader title="Weekly activity — meetings & outreach" description="Week starting date · left axis = interactions · right axis = signed value (₹)" />
            <div className="h-56 px-3 pb-4">
              {weekly.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart margin={{ top: 8, right: 4, left: 0, bottom: 0 }} data={weekly.map(w => ({ ...w, week: w.week.slice(5, 10) }))}>
                    <CartesianGrid vertical={false} stroke={C.line} />
                    <XAxis dataKey="week" tick={axisTick} tickLine={false} axisLine={{ stroke: C.line }} interval={1} />
                    <YAxis yAxisId="left" tick={axisTick} tickLine={false} axisLine={false} width={32} />
                    <YAxis yAxisId="right" orientation="right" tickFormatter={v => `₹${(v / 1000).toFixed(0)}k`} tick={axisTick} tickLine={false} axisLine={false} width={44} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelStyle={{ color: C.muted, marginBottom: 2 }}
                      formatter={(v: unknown, name: unknown) => {
                        const label = name === 'signed_value' ? 'Signed value' : name === 'Meetings' ? 'Meetings' : 'Outreach sent';
                        const display = name === 'signed_value' ? fmt(Number(v)) : String(v);
                        return [display, label] as [string, string];
                      }}
                    />
                    <Legend iconType="plainline" wrapperStyle={{ fontSize: 11, color: C.muted, paddingTop: 6 }} formatter={(v: string) => v === 'signed_value' ? 'Signed value' : v} />
                    <Line yAxisId="left" type="monotone" dataKey="meetings" stroke={C.forest} strokeWidth={2} dot={false} activeDot={{ r: 3.5 }} name="Meetings" />
                    <Line yAxisId="left" type="monotone" dataKey="outreach" stroke={C.muted} strokeWidth={1.5} dot={false} name="Outreach sent" strokeDasharray="4 3" />
                    <Line yAxisId="right" type="monotone" dataKey="signed_value" stroke={C.champagne} strokeWidth={2} dot={false} activeDot={{ r: 3.5 }} name="signed_value" />
                  </LineChart>
                </ResponsiveContainer>
              ) : initialLoading ? <Skeleton className="h-full" /> : (
                <EmptyState title="No weekly activity yet" description="Logged interactions will chart here by week." className="h-full" />
              )}
            </div>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
