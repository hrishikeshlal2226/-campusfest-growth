'use client';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend } from 'recharts';

function fmt(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}k`;
  return `₹${n}`;
}
function pct(n: number) { return `${(n * 100).toFixed(1)}%`; }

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

interface WarmColdSplit {
  warm: { brands_touched: number; opportunities: number; signed: number; signed_value: number; win_rate: number; brand_conversion_rate: number };
  cold: { brands_touched: number; opportunities: number; signed: number; signed_value: number; win_rate: number; brand_conversion_rate: number };
}

type Qualification = Record<string, number>;

interface WeeklyTrend {
  week: string;
  meetings: number;
  outreach: number;
  signed_value: number;
}

const SIGNAL_STYLES: Record<string, string> = {
  scale: 'bg-green-900/60 text-green-300 border border-green-700',
  change: 'bg-amber-900/60 text-amber-300 border border-amber-700',
  stop: 'bg-red-900/60 text-red-300 border border-red-700',
  watch: 'bg-gray-800 text-gray-400 border border-gray-700',
};

export default function Dashboard() {
  const [kpis, setKpis] = useState<KPIs | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [bottleneck, setBottleneck] = useState<Bottleneck | null>(null);
  const [qual, setQual] = useState<Qualification>({});
  const [split, setSplit] = useState<WarmColdSplit | null>(null);
  const [weekly, setWeekly] = useState<WeeklyTrend[]>([]);
  const [asOf, setAsOf] = useState('');
  const [scenario, setScenario] = useState<'base' | 'stretch'>('base');
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    const qs = asOf ? `&asOf=${asOf}` : '';
    const [kRes, cRes, bRes, qRes, sRes, wRes] = await Promise.all([
      fetch(`/api/metrics?type=kpis${qs}`).then(r => r.json()),
      fetch('/api/metrics?type=campaigns').then(r => r.json()),
      fetch('/api/metrics?type=bottleneck').then(r => r.json()),
      fetch('/api/metrics?type=qualification').then(r => r.json()),
      fetch('/api/metrics?type=split').then(r => r.json()),
      fetch('/api/metrics?type=weekly').then(r => r.json()),
    ]);
    setKpis(kRes); setCampaigns(cRes); setBottleneck(bRes); setQual(qRes); setSplit(sRes); setWeekly(Array.isArray(wRes) ? wRes : []);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, [asOf]);

  const resetData = async () => {
    if (!confirm('Reset all data to original seed? This cannot be undone.')) return;
    setResetting(true);
    const seedSecret = process.env.NEXT_PUBLIC_SEED_SECRET ?? '';
    await fetch('/api/seed', { method: 'POST', headers: seedSecret ? { 'x-seed-secret': seedSecret } : {} });
    setResetting(false);
    loadData();
  };

  const funnelData = kpis ? [
    { name: 'Prospects', value: kpis.prospects },
    { name: 'Conversations', value: kpis.conversations },
    { name: 'Proposals', value: kpis.proposals },
    { name: 'Signed', value: kpis.signed },
  ] : [];

  const proj = scenario === 'base' ? kpis?.projectedCashBase : kpis?.projectedCashStretch;
  const target = scenario === 'base' ? kpis?.targets.cashTargetBase : kpis?.targets.cashTargetStretch;

  return (
    <Shell>
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-white">Dashboard</h1>
            <p className="text-xs text-gray-500 mt-0.5">CampusFest 2025 · Sponsorship pipeline</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(['base','stretch'] as const).map(s => (
              <button key={s} onClick={() => setScenario(s)}
                className={`px-3 py-1 rounded text-xs ${scenario === s ? 'bg-indigo-700 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
            <input type="date" value={asOf} onChange={e => setAsOf(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300" />
            <button onClick={loadData} className="text-xs px-3 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-gray-400">Refresh</button>
            <button onClick={resetData} disabled={resetting}
              className="text-xs px-3 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-red-400 disabled:opacity-50">
              {resetting ? 'Resetting…' : 'Reset to original'}
            </button>
          </div>
        </div>

        {/* Bottleneck */}
        {bottleneck && (
          <div className="bg-amber-950/40 border border-amber-800 rounded-lg px-4 py-2.5 text-sm">
            <span className="text-amber-400 font-semibold">Bottleneck: </span>
            <span className="text-gray-300">
              {bottleneck.weakest.from} → {bottleneck.weakest.to}: {pct(bottleneck.weakest.rate)} actual vs {pct(bottleneck.weakest.benchmark)} 2025 benchmark
            </span>
          </div>
        )}

        {loading && <div className="text-xs text-gray-600">Loading…</div>}

        {/* KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Signed Cash', value: fmt(kpis?.signedCash ?? 0), sub: `+${fmt(kpis?.signedInKind ?? 0)} in-kind`, pct: target ? (kpis?.signedCash ?? 0) / target : undefined },
            { label: `Projected (${scenario})`, value: fmt(proj ?? 0), sub: 'assumption-based', pct: target ? (proj ?? 0) / target : undefined },
            { label: 'Cash Target', value: fmt(target ?? 0), sub: `${scenario}` },
            { label: 'Gap to Target', value: fmt(Math.abs((target ?? 0) - (kpis?.signedCash ?? 0))), sub: (target ?? 0) > (kpis?.signedCash ?? 0) ? 'behind' : 'ahead' },
            { label: 'Deals Signed', value: String(kpis?.signed ?? 0), sub: `goal ${kpis?.targets.confirmedPartnershipsGoal ?? 28}`, pct: kpis ? kpis.signed / kpis.targets.confirmedPartnershipsGoal : undefined },
            { label: 'Qualified Brands', value: String(kpis?.qualifiedBrands ?? 0), sub: (kpis && kpis.qualifiedBrands >= kpis.targets.qualifiedBrandsGoal) ? `✓ goal ${kpis.targets.qualifiedBrandsGoal} exceeded` : `goal ${kpis?.targets.qualifiedBrandsGoal ?? 55}`, pct: kpis ? Math.min(1, (kpis.qualifiedBrands ?? 0) / kpis.targets.qualifiedBrandsGoal) : undefined },
            { label: 'Cash Collected', value: fmt(kpis?.cashCollected ?? 0), sub: 'manual entry required' },
          ].map(k => (
            <div key={k.label} className="bg-gray-900 rounded-lg p-3 border border-gray-800">
              <div className="text-xs text-gray-500 mb-1">{k.label}</div>
              <div className="text-xl font-bold text-white">{k.value}</div>
              {k.sub && <div className="text-xs text-gray-600 mt-0.5">{k.sub}</div>}
              {k.pct !== undefined && (
                <div className="mt-1.5">
                  <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, (k.pct ?? 0) * 100)}%` }} />
                  </div>
                  <div className="text-xs text-gray-600 mt-0.5">{pct(k.pct ?? 0)}</div>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Funnel */}
          <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Pipeline Funnel</h2>
            {funnelData.map((d, i) => {
              const prevVal = i > 0 ? funnelData[i - 1].value : d.value;
              const convRate = prevVal > 0 ? d.value / prevVal : 1;
              const widthPct = funnelData[0].value > 0 ? (d.value / funnelData[0].value) * 100 : 0;
              return (
                <div key={d.name}>
                  {i > 0 && <div className="text-center text-xs text-gray-600 my-0.5">↓ {pct(convRate)}</div>}
                  <div className="flex items-center gap-3 mb-0.5">
                    <div className="w-28 text-xs text-gray-400 text-right shrink-0">{d.name}</div>
                    <div className="flex-1 bg-gray-800 rounded h-5 overflow-hidden">
                      <div className="h-full bg-indigo-600 rounded flex items-center justify-end pr-1" style={{ width: `${widthPct}%`, minWidth: d.value > 0 ? '2rem' : '0' }}>
                        <span className="text-xs text-white font-semibold">{d.value}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Qual */}
          <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Brand Qualification</h2>
            {[
              { key: 'qualified', label: 'Qualified', color: 'bg-green-500' },
              { key: 'engaged', label: 'Engaged', color: 'bg-blue-500' },
              { key: 'dormant', label: 'Dormant', color: 'bg-yellow-500' },
              { key: 'unqualified', label: 'Unqualified', color: 'bg-red-500' },
              { key: 'unreviewed', label: 'Unreviewed', color: 'bg-gray-500' },
            ].map(({ key, label, color }) => {
              const v = qual[key] ?? 0;
              const total = Object.values(qual).reduce((a, b) => a + b, 0) || 1;
              return (
                <div key={key} className="flex items-center gap-3 mb-2">
                  <div className="w-20 text-xs text-gray-400 text-right shrink-0">{label}</div>
                  <div className="flex-1 bg-gray-800 rounded h-4 overflow-hidden">
                    <div className={`h-full ${color} rounded`} style={{ width: `${(v / total) * 100}%` }} />
                  </div>
                  <div className="w-6 text-xs text-gray-400 text-right">{v}</div>
                </div>
              );
            })}
            <div className="text-xs text-gray-600 mt-2">Total: {Object.values(qual).reduce((a, b) => a + b, 0)} brands</div>
          </div>
        </div>

        {/* Warm vs Cold split */}
        {split && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['warm', 'cold'] as const).map(seg => {
              const d = split[seg];
              return (
                <div key={seg} className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold text-gray-300 capitalize">{seg} Channel</h2>
                    <span className={`text-xs px-2 py-0.5 rounded ${seg === 'warm' ? 'bg-orange-900/60 text-orange-300' : 'bg-blue-900/60 text-blue-300'}`}>{seg}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-gray-500">Brands touched</div>
                      <div className="text-white font-semibold text-base">{d.brands_touched}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Opportunities</div>
                      <div className="text-white font-semibold text-base">{d.opportunities}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Signed</div>
                      <div className={`font-semibold text-base ${d.signed > 0 ? 'text-green-400' : 'text-gray-400'}`}>{d.signed}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Signed value</div>
                      <div className={`font-semibold text-base ${d.signed_value > 0 ? 'text-green-400' : 'text-gray-400'}`}>{fmt(d.signed_value)}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Win rate <span className="text-gray-600">(signed/opps)</span></div>
                      <div className={`font-semibold ${d.win_rate >= 0.9 ? 'text-green-400' : d.win_rate > 0 ? 'text-amber-400' : 'text-gray-500'}`}>{pct(d.win_rate)}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Brand conv. <span className="text-gray-600">(signed/touched)</span></div>
                      <div className={`font-semibold ${d.brand_conversion_rate >= 0.5 ? 'text-green-400' : d.brand_conversion_rate > 0 ? 'text-amber-400' : 'text-gray-500'}`}>{pct(d.brand_conversion_rate)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Campaign table */}
        <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-300">Campaign Performance</h2>
            <span className="text-xs text-gray-600">Scale = green · Change = amber · Stop = red</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-800 text-gray-500 text-right">
                  <th className="text-left px-3 py-2 font-medium">Campaign</th>
                  <th className="px-3 py-2">Seg</th>
                  <th className="px-3 py-2">Touched</th>
                  <th className="px-3 py-2">Sends</th>
                  <th className="px-3 py-2">Reply%</th>
                  <th className="px-3 py-2">Meet%</th>
                  <th className="px-3 py-2">Opps</th>
                  <th className="px-3 py-2">Signed</th>
                  <th className="px-3 py-2">Win%</th>
                  <th className="px-3 py-2">Value</th>
                  <th className="px-3 py-2">Signal</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map(c => (
                  <tr key={c.campaign_id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                    <td className="px-3 py-2">
                      <div className="text-gray-200 font-medium">{c.campaign_name}</div>
                      <div className="text-gray-600 text-xs">{c.channel}</div>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-1.5 py-0.5 rounded text-xs ${c.segment === 'warm' ? 'bg-orange-900/60 text-orange-300' : 'bg-blue-900/60 text-blue-300'}`}>
                        {c.segment}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-gray-300">{c.brands_touched}</td>
                    <td className="px-3 py-2 text-right text-gray-400">{c.outreach_sent || '—'}</td>
                    <td className="px-3 py-2 text-right text-gray-400">{c.outreach_sent > 0 ? pct(c.reply_rate) : '—'}</td>
                    <td className="px-3 py-2 text-right text-gray-400">{pct(c.meeting_rate)}</td>
                    <td className="px-3 py-2 text-right text-gray-300">{c.opportunities_opened}</td>
                    <td className="px-3 py-2 text-right font-semibold text-white">{c.signed}</td>
                    <td className="px-3 py-2 text-right text-gray-400">{c.opportunities_opened > 0 ? pct(c.win_rate) : '—'}</td>
                    <td className="px-3 py-2 text-right text-green-400 font-medium">{fmt(c.signed_value)}</td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${SIGNAL_STYLES[c.signal]}`}>
                        {c.signal.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Projection chart */}
        <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">Cash — Signed vs Projected vs Targets</h2>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[
                { name: 'Signed (actual)', value: kpis?.signedCash ?? 0 },
                { name: 'Proj. base', value: kpis?.projectedCashBase ?? 0 },
                { name: 'Target base', value: kpis?.targets.cashTargetBase ?? 0 },
                { name: 'Proj. stretch', value: kpis?.projectedCashStretch ?? 0 },
                { name: 'Target stretch', value: kpis?.targets.cashTargetStretch ?? 0 },
              ]}>
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6b7280' }} />
                <YAxis tickFormatter={v => `₹${(v / 100000).toFixed(0)}L`} tick={{ fontSize: 10, fill: '#6b7280' }} />
                <Tooltip formatter={(v: unknown) => typeof v === 'number' ? fmt(v) : String(v)} contentStyle={{ background: '#111827', border: '1px solid #374151', fontSize: 12 }} />
                <Bar dataKey="value" radius={[3, 3, 0, 0]}>
                  {[0,1,2,3,4].map(i => <Cell key={i} fill={['#6366f1','#10b981','#374151','#10b981','#374151'][i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="text-xs text-gray-600 mt-1">Assumption: collection rate 80% (base) / 90% (stretch) of signed cash [A]</div>
        </div>

        {/* Weekly trend */}
        {weekly.length > 0 && (
          <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
            <h2 className="text-sm font-semibold text-gray-300 mb-3">Weekly Activity — Meetings &amp; Outreach</h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weekly.map(w => ({ ...w, week: w.week.slice(5, 10) }))}>
                  <XAxis dataKey="week" tick={{ fontSize: 10, fill: '#6b7280' }} interval={1} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#6b7280' }} />
                  <YAxis yAxisId="right" orientation="right" tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} tick={{ fontSize: 10, fill: '#6b7280' }} />
                  <Tooltip
                    contentStyle={{ background: '#111827', border: '1px solid #374151', fontSize: 11 }}
                    formatter={(v: unknown, name: unknown) => {
                      const label = name === 'signed_value' ? 'Signed value' : name === 'meetings' ? 'Meetings' : 'Outreach sent';
                      const display = name === 'signed_value' ? fmt(Number(v)) : String(v);
                      return [display, label] as [string, string];
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, color: '#9ca3af' }} />
                  <Line yAxisId="left" type="monotone" dataKey="meetings" stroke="#6366f1" strokeWidth={2} dot={false} name="Meetings" />
                  <Line yAxisId="left" type="monotone" dataKey="outreach" stroke="#374151" strokeWidth={1.5} dot={false} name="Outreach sent" strokeDasharray="4 2" />
                  <Line yAxisId="right" type="monotone" dataKey="signed_value" stroke="#10b981" strokeWidth={2} dot={false} name="signed_value" />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="text-xs text-gray-600 mt-1">Week starting date · right axis = signed value (₹) · left axis = interaction count</div>
          </div>
        )}
      </div>
    </Shell>
  );
}
