'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { Columns3, Pencil, Plus, SquareKanban, Table2, Trash2 } from 'lucide-react';
import { api, errorMessage, fmtINR, humanize, jsonBody, toast, useDataChanged, useLoader } from '@/components/client';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InlineError, Input, Modal, PageHeader, Segmented, Select, Skeleton, cx, td, th, useConfirm, type Tone } from '@/components/ui';

const fmt = (n: number) => fmtINR(n, 2);

const STAGES = ['prospecting','contacted','proposal_sent','negotiating','partner_confirmed','lost','withdrawn'] as const;
type Stage = typeof STAGES[number];
const BOARD_STAGES = ['prospecting','contacted','proposal_sent','negotiating','partner_confirmed'] as const;

interface Opportunity {
  id: string; name: string; brand_name: string; campaign_name: string;
  support_type: 'cash' | 'in_kind'; stage: Stage;
  proposed_value_inr: number; confirmed_value_inr: number; cash_received_inr: number;
  owner_name: string; owner_id: string; created_at: string; stage_updated_at: string;
  campaign_segment: string; campaign_id: string; brand_id: string;
}

interface TeamMember { id: string; name: string; }
interface Brand { id: string; name: string; }
interface Campaign { id: string; name: string; }

const STAGE_TONE: Record<string, Tone> = {
  prospecting: 'neutral',
  contacted: 'info',
  proposal_sent: 'outline',
  negotiating: 'warning',
  partner_confirmed: 'success',
  lost: 'critical',
  withdrawn: 'neutral',
};
const STAGE_DOT: Record<string, string> = {
  prospecting: 'bg-muted', contacted: 'bg-info', proposal_sent: 'bg-champagne', negotiating: 'bg-warning', partner_confirmed: 'bg-success',
};

async function loadAll(filterStage: string) {
  const qs = filterStage ? `?stage=${filterStage}` : '';
  const [opps, team, brands, campaigns] = await Promise.all([
    api<Opportunity[]>(`/api/opportunities${qs}`),
    api<TeamMember[]>('/api/team'),
    api<Brand[]>('/api/brands?limit=200'),
    api<Campaign[]>('/api/campaigns'),
  ]);
  return { opps, team, brands, campaigns };
}

export default function Pipeline() {
  const [filterStage, setFilterStage] = useState('');
  const [view, setView] = useState<'table' | 'kanban'>('table');
  const { data, error, loading, initialLoading, reload } = useLoader(() => loadAll(filterStage), [filterStage]);
  useDataChanged(reload);
  const opps = data?.opps ?? [];
  const team = data?.team ?? [];
  const brands = data?.brands ?? [];
  const campaigns = data?.campaigns ?? [];

  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Opportunity>>({});
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const closeForm = () => { setEditing(null); setCreating(false); setForm({}); setFormError(null); };

  const save = async (id: string) => {
    if (!form.name?.trim()) { setFormError('Name is required.'); return; }
    setSaving(true); setFormError(null);
    try {
      await api(`/api/opportunities/${id}`, jsonBody('PATCH', form));
      toast('Deal updated');
      closeForm(); reload();
    } catch (e) { setFormError(errorMessage(e)); }
    finally { setSaving(false); }
  };

  const create = async () => {
    if (!form.name?.trim()) { setFormError('Name is required.'); return; }
    if (!form.brand_id) { setFormError('Choose a brand — every deal must belong to a brand.'); return; }
    setSaving(true); setFormError(null);
    try {
      await api('/api/opportunities', jsonBody('POST', form));
      toast('Deal created');
      closeForm(); reload();
    } catch (e) { setFormError(errorMessage(e)); }
    finally { setSaving(false); }
  };

  const del = async (o: Opportunity) => {
    const ok = await confirm({ title: 'Delete this opportunity?', description: <>“{o.name}” and its stage history will be permanently removed.</>, confirmLabel: 'Delete deal', destructive: true });
    if (!ok) return;
    setDeleting(o.id);
    try {
      await api(`/api/opportunities/${o.id}`, { method: 'DELETE' });
      toast('Deal deleted');
      reload();
    } catch (e) { toast(`Delete failed: ${errorMessage(e)}`, 'error'); }
    finally { setDeleting(null); }
  };

  const startEdit = (o: Opportunity) => { setEditing(o.id); setCreating(false); setFormError(null); setForm({ ...o }); };
  const startCreate = () => { setCreating(true); setEditing(null); setFormError(null); setForm({ stage: 'prospecting', support_type: 'cash', proposed_value_inr: 0, confirmed_value_inr: 0 }); };

  const totalSigned = opps.filter(o => o.stage === 'partner_confirmed' && o.support_type === 'cash').reduce((s, o) => s + o.confirmed_value_inr, 0);
  const totalInKind = opps.filter(o => o.stage === 'partner_confirmed' && o.support_type === 'in_kind').reduce((s, o) => s + o.confirmed_value_inr, 0);
  const totalPipeline = opps.filter(o => !['partner_confirmed','lost','withdrawn'].includes(o.stage)).reduce((s, o) => s + o.proposed_value_inr, 0);
  const closedOut = opps.filter(o => o.stage === 'lost' || o.stage === 'withdrawn').length;

  return (
    <Shell>
      {confirmDialog}
      <div className="mx-auto max-w-[1280px] space-y-6">
        <PageHeader
          eyebrow="Deals"
          title="Pipeline"
          description={filterStage ? <>Showing <span className="text-graphite">{humanize(filterStage)}</span> deals only — totals reflect this filter.</> : 'Every sponsorship opportunity, from first contact to confirmed partner.'}
          actions={<>
            <Segmented label="View" value={view} onChange={setView} options={[
              { value: 'table', label: <><Table2 className="size-3.5" aria-hidden />Table</> },
              { value: 'kanban', label: <><Columns3 className="size-3.5" aria-hidden />Board</> },
            ]} />
            <Select size="sm" value={filterStage} onChange={e => setFilterStage(e.target.value)} aria-label="Filter by stage" className="w-40">
              <option value="">All stages</option>
              {STAGES.map(s => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
            <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={startCreate}>New deal</Button>
          </>}
        />

        {error && <ErrorBanner message={error} onRetry={reload} />}

        {/* Totals */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { label: 'Signed cash', value: fmt(totalSigned), cls: 'text-success-ink' },
            { label: 'In-kind confirmed', value: fmt(totalInKind), cls: 'text-info-ink' },
            { label: 'Open pipeline', value: fmt(totalPipeline), cls: 'text-obsidian', sub: 'proposed value, active stages' },
          ].map(s => (
            <Card key={s.label} as="div" className="min-w-0 px-3 py-3 sm:px-4 sm:py-3.5">
              <div className="truncate text-[10px] font-medium uppercase tracking-[0.1em] text-muted sm:text-[11px]">{s.label}</div>
              {initialLoading ? <Skeleton className="mt-2 h-6 w-24" /> : <div className={cx('mt-1 text-[16px] font-semibold tracking-[-0.025em] tnum sm:text-[22px]', s.cls)}>{s.value}</div>}
              {s.sub && <div className="hidden text-[11px] text-muted sm:block">{s.sub}</div>}
            </Card>
          ))}
        </div>

        <Modal
          open={creating || editing !== null}
          onClose={closeForm}
          size="lg"
          title={creating ? 'New opportunity' : 'Edit opportunity'}
          description={creating ? 'Deals start at a stage you choose; every change is written to stage history.' : <span className="font-mono">{editing}</span>}
          footer={<>
            <Button variant="secondary" onClick={closeForm}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={() => creating ? create() : editing && save(editing)}>{creating ? 'Create deal' : 'Save changes'}</Button>
          </>}
        >
          <OppForm form={form} setForm={setForm} team={team} brands={brands} campaigns={campaigns} mode={creating ? 'create' : 'edit'} error={formError} />
        </Modal>

        {initialLoading ? (
          <Card className="space-y-2 p-5">{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} className="h-10" />)}</Card>
        ) : opps.length === 0 && !error ? (
          <Card><EmptyState icon={<SquareKanban className="size-4" />} title={filterStage ? `No ${humanize(filterStage).toLowerCase()} deals` : 'No deals yet'} description={filterStage ? 'Try another stage, or clear the filter.' : 'Create the first opportunity to start the pipeline.'} action={filterStage ? <Button onClick={() => setFilterStage('')}>Clear filter</Button> : <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={startCreate}>New deal</Button>} /></Card>
        ) : view === 'table' ? (
          <Card className={cx('overflow-hidden transition-opacity', loading && 'opacity-70')}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-[13px]">
                <thead className="bg-paper">
                  <tr className="border-b border-line text-right">
                    <th className={cx(th, 'pl-5 text-left')}>Deal</th>
                    <th className={cx(th, 'text-left')}>Stage</th>
                    <th className={cx(th, 'text-left')}>Type</th>
                    <th className={th}>Proposed</th>
                    <th className={th}>Confirmed</th>
                    <th className={th}>Collected</th>
                    <th className={cx(th, 'text-left')}>Owner</th>
                    <th className={cx(th, 'text-left')}>Campaign</th>
                    <th className={cx(th, 'pr-5')}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {opps.map(o => (
                    <tr key={o.id} className="group transition-colors hover:bg-paper">
                      <td className={cx(td, 'pl-5')}>
                        <div className="max-w-[210px] truncate font-medium text-obsidian" title={o.name}>{o.name}</div>
                        <div className="max-w-[210px] truncate text-xs text-muted">{o.brand_name}</div>
                      </td>
                      <td className={td}><Badge tone={STAGE_TONE[o.stage] ?? 'neutral'} dot>{humanize(o.stage)}</Badge></td>
                      <td className={td}><Badge tone={o.support_type === 'cash' ? 'success' : 'info'}>{o.support_type === 'cash' ? 'cash' : 'in-kind'}</Badge></td>
                      <td className={cx(td, 'text-right tnum text-graphite')}>{fmt(o.proposed_value_inr)}</td>
                      <td className={cx(td, 'text-right tnum font-medium', o.confirmed_value_inr > 0 ? 'text-success-ink' : 'text-muted')}>{o.confirmed_value_inr > 0 ? fmt(o.confirmed_value_inr) : '—'}</td>
                      <td className={cx(td, 'text-right tnum', o.cash_received_inr > 0 ? 'text-info-ink' : 'text-muted')}>{o.cash_received_inr > 0 ? fmt(o.cash_received_inr) : '—'}</td>
                      <td className={cx(td, 'text-graphite')}>{o.owner_name ?? '—'}</td>
                      <td className={cx(td, 'text-muted')}><div className="max-w-[150px] truncate" title={o.campaign_name ?? undefined}>{o.campaign_name ?? '—'}</div></td>
                      <td className={cx(td, 'pr-5')}>
                        <div className="flex justify-end gap-1 opacity-80 transition-opacity group-hover:opacity-100">
                          <Button size="icon-sm" variant="ghost" onClick={() => startEdit(o)} aria-label={`Edit ${o.name}`}><Pencil className="size-3.5" /></Button>
                          <Button size="icon-sm" variant="ghost" className="hover:text-critical-ink hover:bg-critical/[.08]" loading={deleting === o.id} onClick={() => del(o)} aria-label={`Delete ${o.name}`}>{deleting === o.id ? null : <Trash2 className="size-3.5" />}</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <div>
            <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
              <div className="grid min-w-[1000px] grid-cols-5 gap-3">
                {BOARD_STAGES.map(stage => {
                  const items = opps.filter(o => o.stage === stage);
                  const total = items.reduce((s, o) => s + o.proposed_value_inr, 0);
                  return (
                    <div key={stage} className="flex min-h-40 flex-col rounded-xl border border-line bg-stone/35 p-2">
                      <div className="flex items-center justify-between gap-2 px-2 pb-2.5 pt-1.5">
                        <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-obsidian">
                          <span className={cx('size-1.5 shrink-0 rounded-full', STAGE_DOT[stage])} aria-hidden />
                          <span className="truncate">{humanize(stage)}</span>
                          <span className="shrink-0 text-muted tnum">{items.length}</span>
                        </div>
                        <span className="shrink-0 text-[11px] text-muted tnum">{fmt(total)}</span>
                      </div>
                      <div className="space-y-2">
                        {items.map(o => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => startEdit(o)}
                            className="block w-full rounded-lg border border-line bg-white p-3 text-left shadow-card transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-lift cursor-pointer"
                          >
                            <div className="truncate text-[13px] font-medium text-obsidian">{o.name}</div>
                            <div className="truncate text-xs text-muted">{o.brand_name}</div>
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <span className="text-[13px] font-semibold text-obsidian tnum">{fmt(o.proposed_value_inr)}</span>
                              <Badge tone={o.support_type === 'cash' ? 'success' : 'info'}>{o.support_type === 'cash' ? 'cash' : 'in-kind'}</Badge>
                            </div>
                          </button>
                        ))}
                        {items.length === 0 && <div className="rounded-lg border border-dashed border-line-strong/70 px-3 py-6 text-center text-[11px] text-muted">No deals</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {closedOut > 0 && <p className="mt-2 text-xs text-muted">{closedOut} lost / withdrawn deal{closedOut > 1 ? 's are' : ' is'} hidden from the board — switch to Table to see them.</p>}
          </div>
        )}
      </div>
    </Shell>
  );
}

function OppForm({ form, setForm, team, brands, campaigns, mode, error }: {
  form: Partial<Opportunity>; setForm: (f: Partial<Opportunity>) => void;
  team: TeamMember[]; brands: Brand[]; campaigns: Campaign[];
  mode: 'create' | 'edit'; error: string | null;
}) {
  const isEdit = mode === 'edit';
  return (
    <div className="space-y-5">
      <InlineError message={error} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        <Field label="Name" required className="sm:col-span-2">
          <Input value={form.name ?? ''} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Title sponsorship" />
        </Field>
        <Field label="Brand" required={!isEdit} hint={isEdit ? 'set at creation' : undefined} className="sm:col-span-2">
          {isEdit ? (
            <Input value={form.brand_name ?? '—'} disabled readOnly />
          ) : (
            <Select value={form.brand_id ?? ''} onChange={e => setForm({ ...form, brand_id: e.target.value })}>
              <option value="">Select a brand…</option>
              {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Stage">
          <Select value={form.stage ?? 'prospecting'} onChange={e => setForm({ ...form, stage: e.target.value as Stage })}>
            {STAGES.map(s => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
        </Field>
        <Field label="Support type">
          <Select value={form.support_type ?? 'cash'} onChange={e => setForm({ ...form, support_type: e.target.value as 'cash' | 'in_kind' })}>
            <option value="cash">cash</option><option value="in_kind">in-kind</option>
          </Select>
        </Field>
        <Field label="Owner">
          <Select value={form.owner_id ?? ''} onChange={e => setForm({ ...form, owner_id: e.target.value })}>
            <option value="">—</option>
            {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Campaign" hint={isEdit ? 'set at creation' : undefined}>
          {isEdit ? (
            <Input value={form.campaign_name ?? '—'} disabled readOnly />
          ) : (
            <Select value={form.campaign_id ?? ''} onChange={e => setForm({ ...form, campaign_id: e.target.value })}>
              <option value="">—</option>
              {campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Proposed value (₹)">
          <Input type="number" min={0} value={form.proposed_value_inr ?? 0} onChange={e => setForm({ ...form, proposed_value_inr: Number(e.target.value) })} />
        </Field>
        <Field label="Confirmed value (₹)">
          <Input type="number" min={0} value={form.confirmed_value_inr ?? 0} onChange={e => setForm({ ...form, confirmed_value_inr: Number(e.target.value) })} />
        </Field>
        {isEdit && (
          <Field label="Cash received (₹)" hint="manual">
            <Input type="number" min={0} value={form.cash_received_inr ?? 0} onChange={e => setForm({ ...form, cash_received_inr: Number(e.target.value) })} />
          </Field>
        )}
      </div>
      {!isEdit && <p className="text-xs text-muted">Cash received starts at ₹0 and is entered manually once the deal is created.</p>}
    </div>
  );
}
