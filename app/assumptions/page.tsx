'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { Check, SlidersHorizontal, Undo2 } from 'lucide-react';
import { api, errorMessage, jsonBody, toast, useLoader } from '@/components/client';
import { Badge, Button, Card, EmptyState, ErrorBanner, InlineError, PageHeader, Skeleton, cx, th } from '@/components/ui';

interface Assumption { key: string; value: number; note: string | null; }

const GROUPS: { id: string; title: string; description: string; test: (k: string) => boolean }[] = [
  { id: 'collection', title: 'Collection', description: 'Share of signed cash expected to be collected', test: k => k.startsWith('collection_rate') },
  { id: 'stage', title: 'Stage probabilities', description: 'Weights applied to open deals by stage', test: k => k.startsWith('stage_prob') },
  { id: 'targets', title: 'Targets & goals', description: 'Goal lines shown on the dashboard', test: k => k.includes('target') || k.includes('goal') },
  { id: 'scenario', title: 'Scenario model', description: 'Warm / cold planning inputs for the next edition', test: k => k.startsWith('warm_') || k.startsWith('cold_') },
];

function groupOf(key: string) {
  return GROUPS.find(g => g.test(key))?.id ?? 'other';
}

export default function Assumptions() {
  const { data, error, initialLoading, reload } = useLoader(() => api<Assumption[]>('/api/assumptions'), []);
  const rows = data ?? [];
  // In-progress edits are kept as strings so typing (e.g. "0.") is never coerced mid-entry.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const original = Object.fromEntries(rows.map(r => [r.key, Number(r.value)]));
  const changedKeys = Object.keys(edits).filter(k => edits[k].trim() !== '' && Number(edits[k]) !== original[k]);
  const invalidKeys = Object.keys(edits).filter(k => edits[k].trim() === '' || !Number.isFinite(Number(edits[k])));
  const changed = changedKeys.length;

  const setEdit = (key: string, v: string) => {
    setSaved(false);
    setEdits(prev => {
      const next = { ...prev, [key]: v };
      if (v.trim() !== '' && Number(v) === original[key]) delete next[key];
      return next;
    });
  };

  const saveAll = async () => {
    if (invalidKeys.length) { setSaveError(`Enter a number for: ${invalidKeys.join(', ')}`); return; }
    // The PATCH upsert overwrites `note` with whatever is sent (null if omitted), so send the existing note back.
    const notes = Object.fromEntries(rows.map(r => [r.key, r.note]));
    const payload = changedKeys.map(key => ({ key, value: Number(edits[key]), note: notes[key] ?? undefined }));
    if (!payload.length) return;
    setSaving(true); setSaveError(null);
    try {
      await api('/api/assumptions', jsonBody('PATCH', payload));
      setEdits({});
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      toast(`Saved ${payload.length} assumption${payload.length > 1 ? 's' : ''}`);
      reload();
    } catch (e) { setSaveError(errorMessage(e)); }
    finally { setSaving(false); }
  };

  const grouped = [...GROUPS, { id: 'other', title: 'Other', description: 'Additional model inputs', test: () => true }]
    .map(g => ({ ...g, rows: rows.filter(r => groupOf(r.key) === g.id) }))
    .filter(g => g.rows.length > 0);

  return (
    <Shell>
      <div className="mx-auto max-w-[960px] space-y-6">
        <PageHeader
          eyebrow="Model inputs"
          title="Assumptions"
          description="Projections and pipeline weights are computed from these values. Edits affect the dashboard immediately."
          actions={<>
            {saved && <span className="inline-flex items-center gap-1 text-xs font-medium text-success-ink"><Check className="size-3.5" aria-hidden />Saved</span>}
            {(changed > 0 || invalidKeys.length > 0) && <Button icon={<Undo2 className="size-3.5" />} onClick={() => { setEdits({}); setSaveError(null); }}>Discard</Button>}
            <Button variant="primary" loading={saving} disabled={changed === 0} onClick={saveAll}>
              {changed > 0 ? `Save ${changed} change${changed > 1 ? 's' : ''}` : 'No changes'}
            </Button>
          </>}
        />

        {error && <ErrorBanner message={error} onRetry={reload} />}
        <InlineError message={saveError} />

        {initialLoading ? (
          <Card className="space-y-2 p-5">{[0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-10" />)}</Card>
        ) : rows.length === 0 && !error ? (
          <Card><EmptyState icon={<SlidersHorizontal className="size-4" />} title="No assumptions found" description="Reset the data from the dashboard to restore the seeded model inputs." /></Card>
        ) : grouped.map(g => (
          <Card key={g.id} className="overflow-hidden">
            <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
              <div>
                <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-obsidian">{g.title}</h2>
                <p className="mt-0.5 text-xs text-muted">{g.description}</p>
              </div>
              <span className="text-[11px] text-muted tnum">{g.rows.length}</span>
            </div>
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead className="bg-paper">
                  <tr className="border-b border-line text-left">
                    <th className={cx(th, 'w-[38%] pl-5')}>Key</th>
                    <th className={cx(th, 'w-[30%]')}>Value</th>
                    <th className={cx(th, 'pr-5')}>Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {g.rows.map(r => {
                    const edited = edits[r.key] !== undefined;
                    const invalid = invalidKeys.includes(r.key);
                    return (
                      <tr key={r.key} className={cx('transition-colors', edited ? 'bg-champagne/[.07]' : 'hover:bg-paper')}>
                        <td className="py-2.5 pl-5 pr-3 align-middle">
                          <div className="flex items-center gap-2">
                            {edited && <span className="size-1.5 shrink-0 rounded-full bg-champagne" aria-hidden />}
                            <code className="break-all font-mono text-xs text-forest">{r.key}</code>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              step="any"
                              value={edits[r.key] ?? String(r.value)}
                              onChange={e => setEdit(r.key, e.target.value)}
                              aria-label={r.key}
                              aria-invalid={invalid || undefined}
                              className={cx(
                                'h-8 w-32 rounded-lg border bg-white px-2.5 text-[13px] text-obsidian tnum transition-[border-color,box-shadow] focus:outline-none focus:ring-[3px]',
                                invalid ? 'border-critical/60 focus:ring-critical/15' : edited ? 'border-champagne focus:ring-champagne/20' : 'border-line focus:border-forest/45 focus:ring-forest/10',
                              )}
                            />
                            {edited && <Badge tone="champagne" className="tnum">was {r.value}</Badge>}
                          </div>
                        </td>
                        <td className="py-2.5 pl-3 pr-5 align-middle text-xs leading-relaxed text-muted">{r.note ?? ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ))}

        <Card className="p-5">
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-obsidian">How projections use these values</h2>
          <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-graphite">
            <li className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-champagne" aria-hidden /><span><code className="rounded bg-stone/70 px-1 py-px font-mono text-xs text-forest">collection_rate_base/stretch</code> multiplies signed cash value → projected collected cash</span></li>
            <li className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-champagne" aria-hidden /><span><code className="rounded bg-stone/70 px-1 py-px font-mono text-xs text-forest">stage_prob_*</code> weights open pipeline deals for weighted cash projection</span></li>
            <li className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-champagne" aria-hidden /><span><code className="rounded bg-stone/70 px-1 py-px font-mono text-xs text-forest">cash_target_base/stretch</code> sets the goal bars on the dashboard</span></li>
            <li className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-champagne" aria-hidden /><span><code className="rounded bg-stone/70 px-1 py-px font-mono text-xs text-forest">warm_*/cold_*</code> drive the scenario model (not yet wired into live pipeline — reflects next-edition planning)</span></li>
          </ul>
          <p className="mt-4 border-t border-line pt-3 text-xs text-muted">All values marked [A] are assumptions. The dataset has no spend, receipt or city data.</p>
        </Card>
      </div>
    </Shell>
  );
}
