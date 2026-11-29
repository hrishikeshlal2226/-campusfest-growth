'use client';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';

function fmt(n: number) { return n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${(n / 1000).toFixed(0)}k` : `₹${n}`; }
function pct(n: number) { return `${(n * 100).toFixed(1)}%`; }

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

const SIGNAL_STYLES: Record<string, string> = {
  scale: 'bg-green-900/60 text-green-300',
  change: 'bg-amber-900/60 text-amber-300',
  stop: 'bg-red-900/60 text-red-300',
  watch: 'bg-gray-800 text-gray-400',
};

export default function Campaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [metrics, setMetrics] = useState<Metrics[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Campaign>>({});
  const [creating, setCreating] = useState(false);

  const load = async () => {
    const [cRes, mRes, tRes] = await Promise.all([
      fetch('/api/campaigns').then(r => r.json()),
      fetch('/api/metrics?type=campaigns').then(r => r.json()),
      fetch('/api/team').then(r => r.json()),
    ]);
    setCampaigns(cRes); setMetrics(mRes); setTeam(tRes);
  };
  useEffect(() => { load(); }, []);

  const metricsMap = Object.fromEntries(metrics.map(m => [m.campaign_id, m]));

  const save = async (id: string) => {
    await fetch(`/api/campaigns/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    setEditing(null); setForm({}); load();
  };

  const create = async () => {
    if (!form.name) return;
    await fetch('/api/campaigns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    setCreating(false); setForm({}); load();
  };

  const del = async (id: string) => {
    if (!confirm('Delete this campaign?')) return;
    await fetch(`/api/campaigns/${id}`, { method: 'DELETE' }); load();
  };

  const startEdit = (c: Campaign) => { setEditing(c.id); setForm({ ...c }); };

  return (
    <Shell>
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-white">Campaigns</h1>
          <button onClick={() => { setCreating(true); setForm({ status: 'active', segment: 'cold', channel: 'email' }); }}
            className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded text-white font-medium">
            + New Campaign
          </button>
        </div>

        {creating && (
          <CampaignForm form={form} setForm={setForm} team={team}
            onSave={create} onCancel={() => { setCreating(false); setForm({}); }} title="New Campaign" />
        )}

        <div className="space-y-3">
          {campaigns.map(c => {
            const m = metricsMap[c.id];
            const isEditing = editing === c.id;
            return (
              <div key={c.id} className="bg-gray-900 rounded-lg border border-gray-800">
                <div className="p-4">
                  {isEditing ? (
                    <CampaignForm form={form} setForm={setForm} team={team}
                      onSave={() => save(c.id)} onCancel={() => { setEditing(null); setForm({}); }} title="Edit Campaign" />
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-white">{c.name}</span>
                            <span className="text-xs text-gray-500">({c.id})</span>
                            <span className={`px-1.5 py-0.5 text-xs rounded ${c.segment === 'warm' ? 'bg-orange-900/60 text-orange-300' : 'bg-blue-900/60 text-blue-300'}`}>{c.segment}</span>
                            <span className={`px-1.5 py-0.5 text-xs rounded ${c.status === 'active' ? 'bg-green-900/60 text-green-300' : c.status === 'paused' ? 'bg-yellow-900/60 text-yellow-300' : 'bg-red-900/60 text-red-300'}`}>{c.status}</span>
                            {m && <span className={`px-1.5 py-0.5 text-xs rounded font-semibold ${SIGNAL_STYLES[m.signal]}`}>{m.signal.toUpperCase()}</span>}
                          </div>
                          <div className="text-sm text-gray-400 mt-1">{c.objective}</div>
                          <div className="text-xs text-gray-600 mt-0.5">Owner: {c.owner_name} · Channel: {c.channel} · Budget: {fmt(c.budget_inr)}</div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => startEdit(c)} className="text-xs px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded text-gray-400">Edit</button>
                          <button onClick={() => del(c.id)} className="text-xs px-2 py-1 bg-gray-800 hover:bg-red-900 rounded text-gray-400">Del</button>
                        </div>
                      </div>

                      {m && (
                        <div className="grid grid-cols-5 md:grid-cols-9 gap-2 text-center text-xs mt-3 pt-3 border-t border-gray-800">
                          {[
                            { label: 'Touched', value: m.brands_touched },
                            { label: 'Sends', value: m.outreach_sent || '—' },
                            { label: 'Reply%', value: m.outreach_sent > 0 ? pct(m.reply_rate) : '—' },
                            { label: 'Meetings', value: m.meetings_held },
                            { label: 'Meet%', value: pct(m.meeting_rate) },
                            { label: 'Opps', value: m.opportunities_opened },
                            { label: 'Signed', value: m.signed },
                            { label: 'Win%', value: m.opportunities_opened > 0 ? pct(m.win_rate) : '—' },
                            { label: 'Value', value: fmt(m.signed_value) },
                          ].map(stat => (
                            <div key={stat.label} className="bg-gray-800/50 rounded p-1.5">
                              <div className="text-gray-500 text-xs">{stat.label}</div>
                              <div className="text-white font-medium">{stat.value}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {m && (
                        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                          <div className="bg-green-950/30 border border-green-900/50 rounded p-2">
                            <div className="text-green-500 font-medium mb-0.5">Scale if</div>
                            <div className="text-gray-400">{c.scale_rule || '—'}</div>
                          </div>
                          <div className="bg-amber-950/30 border border-amber-900/50 rounded p-2">
                            <div className="text-amber-500 font-medium mb-0.5">Change if</div>
                            <div className="text-gray-400">{c.change_rule || '—'}</div>
                          </div>
                          <div className="bg-red-950/30 border border-red-900/50 rounded p-2">
                            <div className="text-red-500 font-medium mb-0.5">Stop if</div>
                            <div className="text-gray-400">{c.stop_rule || '—'}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}

function CampaignForm({ form, setForm, team, onSave, onCancel, title }: {
  form: Partial<Campaign>; setForm: (f: Partial<Campaign>) => void;
  team: TeamMember[]; onSave: () => void; onCancel: () => void; title: string;
}) {
  const F = (k: keyof Campaign) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-3">
      <div className="text-sm font-semibold text-gray-300">{title}</div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Field label="Name" value={form.name ?? ''} onChange={F('name')} />
        <Field label="Channel" value={form.channel ?? ''} onChange={F('channel')} />
        <div>
          <label className="text-xs text-gray-500 block mb-1">Segment</label>
          <select value={form.segment ?? 'cold'} onChange={F('segment')} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
            <option value="warm">warm</option><option value="cold">cold</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Owner</label>
          <select value={form.owner_id ?? ''} onChange={F('owner_id')} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
            <option value="">—</option>
            {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Status</label>
          <select value={form.status ?? 'active'} onChange={F('status')} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
            <option value="active">active</option><option value="paused">paused</option><option value="stopped">stopped</option>
          </select>
        </div>
        <Field label="Budget (₹)" value={String(form.budget_inr ?? '')} onChange={e => setForm({ ...form, budget_inr: Number(e.target.value) })} type="number" />
        <Field label="Planned Start" value={form.planned_start ?? ''} onChange={F('planned_start')} type="date" />
        <Field label="Planned End" value={form.planned_end ?? ''} onChange={F('planned_end')} type="date" />
      </div>
      <TextareaField label="Objective" value={form.objective ?? ''} onChange={F('objective')} />
      <TextareaField label="Scale Rule" value={form.scale_rule ?? ''} onChange={F('scale_rule')} />
      <TextareaField label="Change Rule" value={form.change_rule ?? ''} onChange={F('change_rule')} />
      <TextareaField label="Stop Rule" value={form.stop_rule ?? ''} onChange={F('stop_rule')} />
      <div className="flex gap-2">
        <button onClick={onSave} className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded text-white font-medium">Save</button>
        <button onClick={onCancel} className="text-xs px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded text-gray-400">Cancel</button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; type?: string }) {
  return (
    <div>
      <label className="text-xs text-gray-500 block mb-1">{label}</label>
      <input type={type} value={value} onChange={onChange} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-indigo-500" />
    </div>
  );
}

function TextareaField({ label, value, onChange }: { label: string; value: string; onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void }) {
  return (
    <div>
      <label className="text-xs text-gray-500 block mb-1">{label}</label>
      <textarea value={value} onChange={onChange} rows={2} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-indigo-500 resize-none" />
    </div>
  );
}
