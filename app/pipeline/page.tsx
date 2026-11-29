'use client';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';

function fmt(n: number) { return n >= 100000 ? `₹${(n / 100000).toFixed(2)}L` : n >= 1000 ? `₹${(n / 1000).toFixed(0)}k` : `₹${n}`; }

const STAGES = ['prospecting','contacted','proposal_sent','negotiating','partner_confirmed','lost','withdrawn'] as const;
type Stage = typeof STAGES[number];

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

const STAGE_COLORS: Record<string, string> = {
  prospecting: 'bg-gray-800',
  contacted: 'bg-blue-900/40',
  proposal_sent: 'bg-indigo-900/40',
  negotiating: 'bg-purple-900/40',
  partner_confirmed: 'bg-green-900/40',
  lost: 'bg-red-900/30',
  withdrawn: 'bg-gray-900/40',
};

export default function Pipeline() {
  const [opps, setOpps] = useState<Opportunity[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Opportunity>>({});
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<'table' | 'kanban'>('table');
  const [filterStage, setFilterStage] = useState('');

  const load = async () => {
    const qs = filterStage ? `?stage=${filterStage}` : '';
    const [oRes, tRes, bRes, cRes] = await Promise.all([
      fetch(`/api/opportunities${qs}`).then(r => r.json()),
      fetch('/api/team').then(r => r.json()),
      fetch('/api/brands?limit=200').then(r => r.json()),
      fetch('/api/campaigns').then(r => r.json()),
    ]);
    setOpps(oRes); setTeam(tRes); setBrands(bRes); setCampaigns(cRes);
  };
  useEffect(() => { load(); }, [filterStage]);

  const save = async (id: string) => {
    await fetch(`/api/opportunities/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    setEditing(null); setForm({}); load();
  };

  const create = async () => {
    if (!form.name) return;
    await fetch('/api/opportunities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    setCreating(false); setForm({}); load();
  };

  const del = async (id: string) => {
    if (!confirm('Delete this opportunity?')) return;
    await fetch(`/api/opportunities/${id}`, { method: 'DELETE' }); load();
  };

  const totalSigned = opps.filter(o => o.stage === 'partner_confirmed' && o.support_type === 'cash').reduce((s, o) => s + o.confirmed_value_inr, 0);
  const totalInKind = opps.filter(o => o.stage === 'partner_confirmed' && o.support_type === 'in_kind').reduce((s, o) => s + o.confirmed_value_inr, 0);
  const totalPipeline = opps.filter(o => !['partner_confirmed','lost','withdrawn'].includes(o.stage)).reduce((s, o) => s + o.proposed_value_inr, 0);

  return (
    <Shell>
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-white">Pipeline</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Signed cash: <span className="text-green-400 font-semibold">{fmt(totalSigned)}</span> ·
              In-kind: <span className="text-blue-400">{fmt(totalInKind)}</span> ·
              Open pipeline: <span className="text-indigo-400">{fmt(totalPipeline)}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(['table','kanban'] as const).map(v => (
              <button key={v} onClick={() => setView(v)}
                className={`text-xs px-3 py-1 rounded ${view === v ? 'bg-indigo-700 text-white' : 'bg-gray-800 text-gray-400'}`}>{v}</button>
            ))}
            <select value={filterStage} onChange={e => setFilterStage(e.target.value)} className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300">
              <option value="">All stages</option>
              {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <button onClick={() => { setCreating(true); setForm({ stage: 'prospecting', support_type: 'cash', proposed_value_inr: 0, confirmed_value_inr: 0 }); }}
              className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded text-white font-medium">+ New Deal</button>
          </div>
        </div>

        {creating && (
          <OppForm form={form} setForm={setForm} team={team} brands={brands} campaigns={campaigns}
            onSave={create} onCancel={() => { setCreating(false); setForm({}); }} title="New Opportunity" />
        )}

        {view === 'table' ? (
          <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-800 text-gray-500 text-right">
                    <th className="text-left px-3 py-2">Deal</th>
                    <th className="px-3 py-2">Stage</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Proposed</th>
                    <th className="px-3 py-2">Confirmed</th>
                    <th className="px-3 py-2">Collected</th>
                    <th className="px-3 py-2">Owner</th>
                    <th className="px-3 py-2">Campaign</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {opps.map(o => editing === o.id ? (
                    <tr key={o.id} className="border-b border-gray-800 bg-gray-800/30">
                      <td colSpan={9} className="px-3 py-3">
                        <OppForm form={form} setForm={setForm} team={team} brands={brands} campaigns={campaigns}
                          onSave={() => save(o.id)} onCancel={() => { setEditing(null); setForm({}); }} title="Edit Opportunity" />
                      </td>
                    </tr>
                  ) : (
                    <tr key={o.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-3 py-2">
                        <div className="text-gray-200 font-medium">{o.name}</div>
                        <div className="text-gray-600">{o.brand_name}</div>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-xs ${STAGE_COLORS[o.stage]}`}>{o.stage.replace('_', ' ')}</span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-xs ${o.support_type === 'cash' ? 'bg-green-900/60 text-green-300' : 'bg-blue-900/60 text-blue-300'}`}>{o.support_type}</span>
                      </td>
                      <td className="px-3 py-2 text-right text-gray-300">{fmt(o.proposed_value_inr)}</td>
                      <td className="px-3 py-2 text-right text-green-400 font-medium">{o.confirmed_value_inr > 0 ? fmt(o.confirmed_value_inr) : '—'}</td>
                      <td className="px-3 py-2 text-right text-blue-400">{o.cash_received_inr > 0 ? fmt(o.cash_received_inr) : '—'}</td>
                      <td className="px-3 py-2 text-right text-gray-400">{o.owner_name ?? '—'}</td>
                      <td className="px-3 py-2 text-right text-gray-600">{o.campaign_name ?? '—'}</td>
                      <td className="px-3 py-2 text-center">
                        <div className="flex gap-1 justify-center">
                          <button onClick={() => { setEditing(o.id); setForm({ ...o }); }} className="text-xs px-2 py-0.5 bg-gray-800 hover:bg-gray-700 rounded text-gray-400">Edit</button>
                          <button onClick={() => del(o.id)} className="text-xs px-2 py-0.5 bg-gray-800 hover:bg-red-900 rounded text-gray-400">Del</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-5 gap-3 overflow-x-auto">
            {(['prospecting','contacted','proposal_sent','negotiating','partner_confirmed'] as const).map(stage => (
              <div key={stage} className="bg-gray-900 rounded-lg p-3 border border-gray-800 min-w-40">
                <div className="text-xs font-semibold text-gray-400 mb-2 capitalize">{stage.replace('_',' ')}</div>
                <div className="space-y-2">
                  {opps.filter(o => o.stage === stage).map(o => (
                    <div key={o.id} className="bg-gray-800 rounded p-2 text-xs cursor-pointer hover:bg-gray-700"
                      onClick={() => { setEditing(o.id); setForm({ ...o }); setView('table'); }}>
                      <div className="text-gray-200 font-medium truncate">{o.name}</div>
                      <div className="text-gray-500">{o.brand_name}</div>
                      <div className="text-green-400 font-medium mt-1">{fmt(o.support_type === 'cash' ? o.proposed_value_inr : o.proposed_value_inr)}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}

function OppForm({ form, setForm, team, brands, campaigns, onSave, onCancel, title }: {
  form: Partial<Opportunity>; setForm: (f: Partial<Opportunity>) => void;
  team: TeamMember[]; brands: Brand[]; campaigns: Campaign[];
  onSave: () => void; onCancel: () => void; title: string;
}) {
  return (
    <div className="space-y-3">
      <div className="text-sm font-semibold text-gray-300">{title}</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="col-span-2">
          <label className="text-xs text-gray-500 block mb-1">Name</label>
          <input value={form.name ?? ''} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Stage</label>
          <select value={form.stage ?? 'prospecting'} onChange={e => setForm({ ...form, stage: e.target.value as Stage })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
            {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Support Type</label>
          <select value={form.support_type ?? 'cash'} onChange={e => setForm({ ...form, support_type: e.target.value as 'cash' | 'in_kind' })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
            <option value="cash">cash</option><option value="in_kind">in_kind</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Proposed Value (₹)</label>
          <input type="number" value={form.proposed_value_inr ?? 0} onChange={e => setForm({ ...form, proposed_value_inr: Number(e.target.value) })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Confirmed Value (₹)</label>
          <input type="number" value={form.confirmed_value_inr ?? 0} onChange={e => setForm({ ...form, confirmed_value_inr: Number(e.target.value) })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Cash Received (₹) <span className="text-gray-600">[manual]</span></label>
          <input type="number" value={form.cash_received_inr ?? 0} onChange={e => setForm({ ...form, cash_received_inr: Number(e.target.value) })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Owner</label>
          <select value={form.owner_id ?? ''} onChange={e => setForm({ ...form, owner_id: e.target.value })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
            <option value="">—</option>
            {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Campaign</label>
          <select value={form.campaign_id ?? ''} onChange={e => setForm({ ...form, campaign_id: e.target.value })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
            <option value="">—</option>
            {campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={onSave} className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded text-white font-medium">Save</button>
        <button onClick={onCancel} className="text-xs px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded text-gray-400">Cancel</button>
      </div>
    </div>
  );
}
