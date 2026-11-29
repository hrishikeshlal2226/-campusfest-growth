'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { CalendarDays, ListChecks, Megaphone, Plus, Sparkles, Trash2, User } from 'lucide-react';
import { api, errorMessage, jsonBody, toast, useDataChanged, useLoader } from '@/components/client';
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InlineError, Input, Modal, PageHeader, Select, Skeleton, Textarea, cx, useConfirm, type Tone } from '@/components/ui';

interface Task {
  id: string; title: string; description: string; campaign_id: string | null;
  opportunity_id: string | null; owner_id: string | null; owner_name: string | null;
  due_date: string | null; status: 'todo' | 'doing' | 'done'; priority: string;
  created_by: 'user' | 'ai'; source_insight: string | null;
  created_at: string; campaign_name: string | null;
}

interface TeamMember { id: string; name: string; }
interface Campaign { id: string; name: string; }

const STATUS_TONE: Record<string, Tone> = { todo: 'neutral', doing: 'info', done: 'success' };
const STATUS_LABEL: Record<string, string> = { todo: 'To do', doing: 'Doing', done: 'Done' };
const PRIORITY: Record<string, { tone: Tone; label: string }> = {
  low: { tone: 'outline', label: 'Low' }, medium: { tone: 'warning', label: 'Medium' }, high: { tone: 'critical', label: 'High' },
};

function isOverdue(due: string | null) {
  if (!due) return false;
  return new Date(due) < new Date();
}

async function loadAll(filterStatus: string, filterOwner: string) {
  const qs = [filterStatus && `status=${filterStatus}`, filterOwner && `owner_id=${filterOwner}`].filter(Boolean).join('&');
  const [tasks, team, campaigns] = await Promise.all([
    api<Task[]>(`/api/tasks${qs ? '?' + qs : ''}`),
    api<TeamMember[]>('/api/team'),
    api<Campaign[]>('/api/campaigns'),
  ]);
  return { tasks, team, campaigns };
}

const EMPTY_FORM: Partial<Task> = { status: 'todo', priority: 'medium' };

export default function Tasks() {
  const [filterStatus, setFilterStatus] = useState('');
  const [filterOwner, setFilterOwner] = useState('');
  const { data, error, loading, initialLoading, reload } = useLoader(() => loadAll(filterStatus, filterOwner), [filterStatus, filterOwner]);
  useDataChanged(reload);
  const tasks = data?.tasks ?? [];
  const team = data?.team ?? [];
  const campaigns = data?.campaigns ?? [];

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<Partial<Task>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const updateTask = async (id: string, patch: Partial<Task>) => {
    setBusy(id);
    try {
      await api(`/api/tasks/${id}`, jsonBody('PATCH', patch));
      if (patch.status) toast(`Marked as ${STATUS_LABEL[patch.status].toLowerCase()}`);
    } catch (e) { toast(`Update failed: ${errorMessage(e)}`, 'error'); }
    finally { setBusy(null); reload(); }
  };

  const closeForm = () => { setCreating(false); setForm(EMPTY_FORM); setFormError(null); };

  const createTask = async () => {
    if (!form.title?.trim()) { setFormError('Title is required.'); return; }
    setSaving(true); setFormError(null);
    try {
      await api('/api/tasks', jsonBody('POST', form));
      toast('Task created');
      closeForm(); reload();
    } catch (e) { setFormError(errorMessage(e)); }
    finally { setSaving(false); }
  };

  const del = async (t: Task) => {
    const ok = await confirm({ title: 'Delete task?', description: <>“{t.title}” will be permanently removed.</>, confirmLabel: 'Delete task', destructive: true });
    if (!ok) return;
    setBusy(t.id);
    try {
      await api(`/api/tasks/${t.id}`, { method: 'DELETE' });
      toast('Task deleted');
    } catch (e) { toast(`Delete failed: ${errorMessage(e)}`, 'error'); }
    finally { setBusy(null); reload(); }
  };

  const aiTasks = tasks.filter(t => t.created_by === 'ai');
  const overdue = tasks.filter(t => isOverdue(t.due_date) && t.status !== 'done').length;
  const filtered = !!(filterStatus || filterOwner);

  return (
    <Shell>
      {confirmDialog}
      <div className="mx-auto max-w-[1040px] space-y-6">
        <PageHeader
          eyebrow="Execution"
          title="Tasks"
          description={initialLoading ? 'Loading tasks…' : <><span className="tnum">{tasks.length}</span> total · <span className="tnum">{aiTasks.length}</span> from AI · <span className={cx('tnum', overdue > 0 && 'text-critical-ink')}>{overdue} overdue</span>{filtered && ' · filtered'}</>}
          actions={<>
            <Select size="sm" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} aria-label="Filter by status" className="w-32">
              <option value="">All status</option>
              <option value="todo">To do</option><option value="doing">Doing</option><option value="done">Done</option>
            </Select>
            <Select size="sm" value={filterOwner} onChange={e => setFilterOwner(e.target.value)} aria-label="Filter by owner" className="w-36">
              <option value="">All owners</option>
              {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
            <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={() => { setCreating(true); setForm(EMPTY_FORM); setFormError(null); }}>New task</Button>
          </>}
        />

        {error && <ErrorBanner message={error} onRetry={reload} />}

        <Modal
          open={creating}
          onClose={closeForm}
          title="New task"
          description="Assign an owner and due date so it shows up in the right queue."
          footer={<>
            <Button variant="secondary" onClick={closeForm}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={createTask}>Create task</Button>
          </>}
        >
          <div className="space-y-4">
            <InlineError message={formError} />
            <Field label="Title" required><Input value={form.title ?? ''} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Follow up with shortlisted brands" /></Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Owner">
                <Select value={form.owner_id ?? ''} onChange={e => setForm({ ...form, owner_id: e.target.value })}>
                  <option value="">—</option>
                  {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </Field>
              <Field label="Due date"><Input type="date" value={form.due_date ?? ''} onChange={e => setForm({ ...form, due_date: e.target.value })} /></Field>
              <Field label="Priority">
                <Select value={form.priority ?? 'medium'} onChange={e => setForm({ ...form, priority: e.target.value })}>
                  <option value="low">low</option><option value="medium">medium</option><option value="high">high</option>
                </Select>
              </Field>
              <Field label="Campaign">
                <Select value={form.campaign_id ?? ''} onChange={e => setForm({ ...form, campaign_id: e.target.value })}>
                  <option value="">—</option>
                  {campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Description"><Textarea rows={3} value={form.description ?? ''} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
          </div>
        </Modal>

        {initialLoading ? (
          <div className="space-y-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
        ) : tasks.length === 0 && !error ? (
          <Card>
            <EmptyState
              icon={<ListChecks className="size-4" />}
              title={filtered ? 'No tasks match these filters' : 'No tasks yet'}
              description={filtered ? 'Try another status or owner.' : 'Create one or ask the AI Analyst to propose one.'}
              action={filtered ? <Button onClick={() => { setFilterStatus(''); setFilterOwner(''); }}>Clear filters</Button> : undefined}
            />
          </Card>
        ) : (
          <Card className={cx('divide-y divide-line overflow-hidden transition-opacity', loading && 'opacity-70')}>
            {tasks.map(t => {
              const late = isOverdue(t.due_date) && t.status !== 'done';
              const prio = PRIORITY[t.priority];
              return (
                <div key={t.id} className={cx('relative flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-paper sm:flex-row sm:items-start', busy === t.id && 'opacity-60')}>
                  {late && <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-critical" aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cx('mr-1 text-[14px] font-medium tracking-[-0.01em]', t.status === 'done' ? 'text-muted line-through decoration-muted/50' : 'text-obsidian')}>{t.title}</span>
                      {t.created_by === 'ai' && <Badge tone="champagne"><Sparkles className="size-2.5" aria-hidden />AI</Badge>}
                      {late && <Badge tone="critical" dot>Overdue</Badge>}
                      {prio ? <Badge tone={prio.tone}>{prio.label}</Badge> : <Badge tone="outline">{t.priority}</Badge>}
                    </div>
                    {t.description && <p className="mt-1 text-[13px] leading-relaxed text-graphite">{t.description}</p>}
                    {t.source_insight && (
                      <p className="mt-2 border-l-2 border-champagne/70 pl-2.5 text-xs italic leading-relaxed text-champagne-deep">AI insight: {t.source_insight}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      {t.owner_name && <span className="inline-flex items-center gap-1"><User className="size-3" aria-hidden />{t.owner_name}</span>}
                      {t.due_date && <span className={cx('inline-flex items-center gap-1 tnum', late && 'text-critical-ink')}><CalendarDays className="size-3" aria-hidden />Due {t.due_date.slice(0, 10)}</span>}
                      {t.campaign_name && <span className="inline-flex items-center gap-1"><Megaphone className="size-3" aria-hidden />{t.campaign_name}</span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge tone={STATUS_TONE[t.status]} dot className="hidden sm:inline-flex">{STATUS_LABEL[t.status]}</Badge>
                    <Select
                      size="sm"
                      value={t.status}
                      disabled={busy === t.id}
                      onChange={e => updateTask(t.id, { status: e.target.value as Task['status'] })}
                      aria-label={`Status for ${t.title}`}
                      className="w-28"
                    >
                      <option value="todo">To do</option><option value="doing">Doing</option><option value="done">Done</option>
                    </Select>
                    <Button size="icon-sm" variant="ghost" className="size-8 hover:bg-critical/[.08] hover:text-critical-ink" onClick={() => del(t)} disabled={busy === t.id} aria-label={`Delete ${t.title}`}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </Shell>
  );
}
