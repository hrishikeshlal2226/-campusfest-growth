'use client';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';

interface Task {
  id: string; title: string; description: string; campaign_id: string | null;
  opportunity_id: string | null; owner_id: string | null; owner_name: string | null;
  due_date: string | null; status: 'todo' | 'doing' | 'done'; priority: string;
  created_by: 'user' | 'ai'; source_insight: string | null;
  created_at: string; campaign_name: string | null;
}

interface TeamMember { id: string; name: string; }
interface Campaign { id: string; name: string; }

const STATUS_COLORS: Record<string, string> = {
  todo: 'bg-gray-800 text-gray-300',
  doing: 'bg-blue-900/60 text-blue-300',
  done: 'bg-green-900/60 text-green-300',
};
const PRIORITY_COLORS: Record<string, string> = {
  low: 'text-gray-500', medium: 'text-yellow-500', high: 'text-red-400',
};

function isOverdue(due: string | null) {
  if (!due) return false;
  return new Date(due) < new Date();
}

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<Partial<Task>>({ status: 'todo', priority: 'medium' });
  const [filterStatus, setFilterStatus] = useState('');
  const [filterOwner, setFilterOwner] = useState('');

  const load = async () => {
    const qs = [filterStatus && `status=${filterStatus}`, filterOwner && `owner_id=${filterOwner}`].filter(Boolean).join('&');
    const [tRes, tmRes, cRes] = await Promise.all([
      fetch(`/api/tasks${qs ? '?' + qs : ''}`).then(r => r.json()),
      fetch('/api/team').then(r => r.json()),
      fetch('/api/campaigns').then(r => r.json()),
    ]);
    setTasks(tRes); setTeam(tmRes); setCampaigns(cRes);
  };
  useEffect(() => { load(); }, [filterStatus, filterOwner]);

  const updateTask = async (id: string, patch: Partial<Task>) => {
    await fetch(`/api/tasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
    load();
  };

  const createTask = async () => {
    if (!form.title) return;
    await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    setCreating(false); setForm({ status: 'todo', priority: 'medium' }); load();
  };

  const del = async (id: string) => {
    if (!confirm('Delete task?')) return;
    await fetch(`/api/tasks/${id}`, { method: 'DELETE' }); load();
  };

  const aiTasks = tasks.filter(t => t.created_by === 'ai');
  const todo = tasks.filter(t => t.status === 'todo');
  const doing = tasks.filter(t => t.status === 'doing');
  const done = tasks.filter(t => t.status === 'done');

  return (
    <Shell>
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-white">Tasks</h1>
            <p className="text-xs text-gray-500 mt-0.5">{tasks.length} total · {aiTasks.length} from AI · {tasks.filter(t => isOverdue(t.due_date) && t.status !== 'done').length} overdue</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300">
              <option value="">All status</option>
              <option value="todo">todo</option><option value="doing">doing</option><option value="done">done</option>
            </select>
            <select value={filterOwner} onChange={e => setFilterOwner(e.target.value)} className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300">
              <option value="">All owners</option>
              {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <button onClick={() => { setCreating(true); setForm({ status: 'todo', priority: 'medium' }); }}
              className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded text-white font-medium">+ New Task</button>
          </div>
        </div>

        {creating && (
          <div className="bg-gray-900 rounded-lg border border-gray-800 p-4 space-y-3">
            <div className="text-sm font-semibold text-gray-300">New Task</div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-gray-500 block mb-1">Title</label>
                <input value={form.title ?? ''} onChange={e => setForm({ ...form, title: e.target.value })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Owner</label>
                <select value={form.owner_id ?? ''} onChange={e => setForm({ ...form, owner_id: e.target.value })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
                  <option value="">—</option>
                  {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Due Date</label>
                <input type="date" value={form.due_date ?? ''} onChange={e => setForm({ ...form, due_date: e.target.value })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none" />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Priority</label>
                <select value={form.priority ?? 'medium'} onChange={e => setForm({ ...form, priority: e.target.value })} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200">
                  <option value="low">low</option><option value="medium">medium</option><option value="high">high</option>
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
            <div>
              <label className="text-xs text-gray-500 block mb-1">Description</label>
              <textarea value={form.description ?? ''} onChange={e => setForm({ ...form, description: e.target.value })} rows={2} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 focus:outline-none resize-none" />
            </div>
            <div className="flex gap-2">
              <button onClick={createTask} className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded text-white font-medium">Create</button>
              <button onClick={() => { setCreating(false); setForm({ status: 'todo', priority: 'medium' }); }} className="text-xs px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded text-gray-400">Cancel</button>
            </div>
          </div>
        )}

        {/* Task list */}
        <div className="space-y-2">
          {tasks.length === 0 && <div className="text-gray-600 text-sm">No tasks yet. Create one or ask the AI Analyst to propose one.</div>}
          {tasks.map(t => (
            <div key={t.id} className={`bg-gray-900 rounded-lg border p-3 ${isOverdue(t.due_date) && t.status !== 'done' ? 'border-red-800' : 'border-gray-800'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`font-medium text-sm ${t.status === 'done' ? 'line-through text-gray-500' : 'text-white'}`}>{t.title}</span>
                    {t.created_by === 'ai' && <span className="px-1.5 py-0.5 bg-purple-900/60 text-purple-300 rounded text-xs">AI</span>}
                    {isOverdue(t.due_date) && t.status !== 'done' && <span className="px-1.5 py-0.5 bg-red-900/60 text-red-300 rounded text-xs">Overdue</span>}
                    <span className={`px-1.5 py-0.5 rounded text-xs ${STATUS_COLORS[t.status]}`}>{t.status}</span>
                    <span className={`text-xs font-semibold ${PRIORITY_COLORS[t.priority] || 'text-gray-500'}`}>{t.priority}</span>
                  </div>
                  {t.description && <div className="text-xs text-gray-400 mt-1">{t.description}</div>}
                  {t.source_insight && <div className="text-xs text-purple-400 mt-1 italic">AI insight: {t.source_insight}</div>}
                  <div className="flex gap-3 mt-1 text-xs text-gray-600 flex-wrap">
                    {t.owner_name && <span>Owner: {t.owner_name}</span>}
                    {t.due_date && <span>Due: {t.due_date.slice(0, 10)}</span>}
                    {t.campaign_name && <span>Campaign: {t.campaign_name}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <select value={t.status} onChange={e => updateTask(t.id, { status: e.target.value as Task['status'] })}
                    className="bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-xs text-gray-300">
                    <option value="todo">todo</option><option value="doing">doing</option><option value="done">done</option>
                  </select>
                  <button onClick={() => del(t.id)} className="text-xs px-2 py-0.5 bg-gray-800 hover:bg-red-900 rounded text-gray-500">×</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
