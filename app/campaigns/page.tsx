'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage, fmtINR as fmt, jsonBody, pct, toast, useDataChanged, useLoader } from '@/components/client';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InlineError, Input, Modal, PageHeader, SEGMENT_TONE, SIGNAL_TONE, Select, Skeleton, Textarea, cx, useConfirm, type Tone } from '@/components/ui';

interface Campaign {
  id: string; name: string; channel: string; segment: string; status: string;
  owner_id: string; owner_name: string; objective: string; budget_inr: number;
  planned_start: string; planned_end: string; idea_rank: number | null;
  scale_rule: string; change_rule: string; stop_rule: string;
}

interface TeamMember { id: string; name: string; }

interface Metrics {
  campaign_id: string; brands_touched: number; outreach_sent: number;
  meetings_held: number; opportunities_opened: number; signed: number;
  signed_value: number; reply_rate: number; meeting_rate: number;
  win_rate: number; signal: string;
}

const STATUS_TONE: Record<string, Tone> = { active: 'success', paused: 'warning', stopped: 'critical' };

async function loadAll() {
  const [campaigns, metrics, team] = await Promise.all([
    api<Campaign[]>('/api/campaigns'),
    api<Metrics[]>('/api/metrics?type=campaigns'),
    api<TeamMember[]>('/api/team'),
  ]);
  return { campaigns, metrics, team };
}

export default function Campaigns() {
  const { data, error, initialLoading, reload } = useLoader(loadAll, []);
  useDataChanged(reload);
  const campaigns = data?.campaigns ?? [];
  const metrics = data?.metrics ?? [];
  const team = data?.team ?? [];

  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Campaign>>({});
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const metricsMap = Object.fromEntries(metrics.map(m => [m.campaign_id, m]));

  const closeForm = () => { setEditing(null); setCreating(false); setForm({}); setFormError(null); };

  const save = async (id: string) => {
    if (!form.name?.trim()) { setFormError('Name is required.'); return; }
    setSaving(true); setFormError(null);
    try {
      await api(`/api/campaigns/${id}`, jsonBody('PATCH', form));
      toast('Campaign updated');
      closeForm(); reload();
    } catch (e) { setFormError(errorMessage(e)); }
    finally { setSaving(false); }
  };

  const create = async () => {
    if (!form.name?.trim()) { setFormError('Name is required.'); return; }
    setSaving(true); setFormError(null);
    try {
      await api('/api/campaigns', jsonBody('POST', form));
      toast('Campaign created');
      closeForm(); reload();
    } catch (e) { setFormError(errorMessage(e)); }
    finally { setSaving(false); }
  };

  const del = async (c: Campaign) => {
    const ok = await confirm({ title: 'Delete this campaign?', description: <>“{c.name}” will be permanently removed.</>, confirmLabel: 'Delete campaign', destructive: true });
    if (!ok) return;
    setDeleting(c.id);
    try {
      await api(`/api/campaigns/${c.id}`, { method: 'DELETE' });
      toast('Campaign deleted');
      reload();
    } catch (e) { toast(`Delete failed: ${errorMessage(e)}`, 'error'); }
    finally { setDeleting(null); }
  };

  const startEdit = (c: Campaign) => { setEditing(c.id); setCreating(false); setFormError(null); setForm({ ...c }); };
  const startCreate = () => { setCreating(true); setEditing(null); setFormError(null); setForm({ status: 'active', segment: 'cold', channel: 'email' }); };

  const active = campaigns.filter(c => c.status === 'active').length;

  return (
    <Shell>
      {confirmDialog}
      <div className="mx-auto max-w-[1280px] space-y-6">
        <PageHeader
          eyebrow="Growth programs"
          title="Campaigns"
          description={initialLoading ? 'Loading campaigns…' : `${campaigns.length} campaigns · ${active} active · budgets, rules and live performance`}
          actions={<Button variant="primary" icon={<Plus className="size-3.5" />} onClick={startCreate}>New campaign</Button>}
        />

        {error && <ErrorBanner message={error} onRetry={reload} />}

        <Modal
          open={creating || editing !== null}
          onClose={closeForm}
          size="lg"
          title={creating ? 'New campaign' : 'Edit campaign'}
          description={editing ? <span className="font-mono">{editing}</span> : 'Define the channel, owner and the rules that decide whether to scale, change or stop.'}
          footer={<>
            <Button variant="secondary" onClick={closeForm}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={() => creating ? create() : editing && save(editing)}>{creating ? 'Create campaign' : 'Save changes'}</Button>
          </>}
        >
          <CampaignForm form={form} setForm={setForm} team={team} error={formError} />
        </Modal>

        <div className="space-y-4">
          {initialLoading && [0, 1, 2].map(i => <Skeleton key={i} className="h-48 rounded-xl" />)}
          {!initialLoading && !error && campaigns.length === 0 && (
            <Card><EmptyState icon={<Megaphone className="size-4" />} title="No campaigns yet" description="Create your first campaign to start tracking outreach and conversions." action={<Button variant="primary" icon={<Plus className="size-3.5" />} onClick={startCreate}>New campaign</Button>} /></Card>
          )}
          {campaigns.map(c => {
            const m = metricsMap[c.id];
            return (
              <Card key={c.id} as="article" className="overflow-hidden">
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-obsidian">{c.name}</h2>
                      <span className="font-mono text-[11px] text-muted">{c.id}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={SEGMENT_TONE[c.segment] ?? 'neutral'}>{c.segment}</Badge>
                      <Badge tone={STATUS_TONE[c.status] ?? 'neutral'} dot>{c.status}</Badge>
                      {m && <Badge tone={SIGNAL_TONE[m.signal] ?? 'neutral'} className="uppercase tracking-[0.06em]">{m.signal}</Badge>}
                    </div>
                    {c.objective && <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-graphite">{c.objective}</p>}
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      <span>Owner <span className="text-graphite">{c.owner_name ?? '—'}</span></span>
                      <span>Channel <span className="text-graphite">{c.channel}</span></span>
                      <span>Budget <span className="text-graphite tnum">{fmt(c.budget_inr)}</span></span>
                      {(c.planned_start || c.planned_end) && <span>Window <span className="text-graphite tnum">{c.planned_start?.slice(0, 10) || '—'} → {c.planned_end?.slice(0, 10) || '—'}</span></span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button size="xs" icon={<Pencil className="size-3" />} onClick={() => startEdit(c)}>Edit</Button>
                    <Button size="xs" variant="danger" icon={<Trash2 className="size-3" />} loading={deleting === c.id} onClick={() => del(c)}>Delete</Button>
                  </div>
                </div>

                {m && (
                  <div className="grid grid-cols-3 gap-px border-t border-line bg-line lg:grid-cols-9">
                    {[
                      { label: 'Touched', value: m.brands_touched },
                      { label: 'Sends', value: m.outreach_sent || '—' },
                      { label: 'Reply %', value: m.outreach_sent > 0 ? pct(m.reply_rate) : '—' },
                      { label: 'Meetings', value: m.meetings_held },
                      { label: 'Meet %', value: pct(m.meeting_rate) },
                      { label: 'Opps', value: m.opportunities_opened },
                      { label: 'Signed', value: m.signed },
                      { label: 'Win %', value: m.opportunities_opened > 0 ? pct(m.win_rate) : '—' },
                      { label: 'Value', value: fmt(m.signed_value), accent: true },
                    ].map(stat => (
                      <div key={stat.label} className="bg-paper px-4 py-3">
                        <div className="text-[11px] text-muted">{stat.label}</div>
                        <div className={cx('mt-0.5 text-[15px] font-semibold tracking-[-0.01em] tnum', stat.accent ? 'text-success-ink' : 'text-obsidian')}>{stat.value}</div>
                      </div>
                    ))}
                  </div>
                )}

                {m && (
                  <div className="grid grid-cols-1 gap-3 border-t border-line p-5 md:grid-cols-3">
                    {[
                      { label: 'Scale if', rule: c.scale_rule, tone: 'bg-success', active: m.signal === 'scale' },
                      { label: 'Change if', rule: c.change_rule, tone: 'bg-warning', active: m.signal === 'change' },
                      { label: 'Stop if', rule: c.stop_rule, tone: 'bg-critical', active: m.signal === 'stop' },
                    ].map(r => (
                      <div key={r.label} className={cx('relative rounded-lg border py-2.5 pl-4 pr-3', r.active ? 'border-line-strong bg-white shadow-card' : 'border-line bg-paper/60')}>
                        <span className={cx('absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full', r.tone)} aria-hidden />
                        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.1em] text-graphite">
                          {r.label}
                          {r.active && <span className="rounded bg-obsidian px-1.5 py-px text-[9px] tracking-[0.1em] text-ivory">Current</span>}
                        </div>
                        <div className="mt-1 text-xs leading-relaxed text-graphite">{r.rule || '—'}</div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}

function CampaignForm({ form, setForm, team, error }: {
  form: Partial<Campaign>; setForm: (f: Partial<Campaign>) => void; team: TeamMember[]; error: string | null;
}) {
  const F = (k: keyof Campaign) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-5">
      <InlineError message={error} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
        <Field label="Name" required className="sm:col-span-2 md:col-span-1"><Input value={form.name ?? ''} onChange={F('name')} placeholder="e.g. Brand Discovery Email" /></Field>
        <Field label="Channel"><Input value={form.channel ?? ''} onChange={F('channel')} /></Field>
        <Field label="Segment">
          <Select value={form.segment ?? 'cold'} onChange={F('segment')}>
            <option value="warm">warm</option><option value="cold">cold</option>
          </Select>
        </Field>
        <Field label="Owner">
          <Select value={form.owner_id ?? ''} onChange={F('owner_id')}>
            <option value="">—</option>
            {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={form.status ?? 'active'} onChange={F('status')}>
            <option value="active">active</option><option value="paused">paused</option><option value="stopped">stopped</option>
          </Select>
        </Field>
        <Field label="Budget (₹)"><Input type="number" min={0} value={String(form.budget_inr ?? '')} onChange={e => setForm({ ...form, budget_inr: Number(e.target.value) })} /></Field>
        <Field label="Planned start"><Input type="date" value={form.planned_start?.slice(0, 10) ?? ''} onChange={F('planned_start')} /></Field>
        <Field label="Planned end"><Input type="date" value={form.planned_end?.slice(0, 10) ?? ''} onChange={F('planned_end')} /></Field>
      </div>
      <Field label="Objective"><Textarea value={form.objective ?? ''} onChange={F('objective')} /></Field>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field label="Scale rule"><Textarea rows={3} value={form.scale_rule ?? ''} onChange={F('scale_rule')} /></Field>
        <Field label="Change rule"><Textarea rows={3} value={form.change_rule ?? ''} onChange={F('change_rule')} /></Field>
        <Field label="Stop rule"><Textarea rows={3} value={form.stop_rule ?? ''} onChange={F('stop_rule')} /></Field>
      </div>
    </div>
  );
}
