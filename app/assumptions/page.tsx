'use client';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';

interface Assumption { key: string; value: number; note: string | null; }

export default function Assumptions() {
  const [rows, setRows] = useState<Assumption[]>([]);
  const [edits, setEdits] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState(false);

  const load = async () => {
    const data = await fetch('/api/assumptions').then(r => r.json());
    setRows(data);
  };
  useEffect(() => { load(); }, []);

  const saveAll = async () => {
    const payload = Object.entries(edits).map(([key, value]) => ({ key, value }));
    if (!payload.length) return;
    await fetch('/api/assumptions', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    setEdits({});
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    load();
  };

  const changed = Object.keys(edits).length;

  return (
    <Shell>
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">Assumptions</h1>
            <p className="text-xs text-gray-500 mt-0.5">Projections and pipeline weights are computed from these values. Edits affect the dashboard immediately.</p>
          </div>
          {changed > 0 && (
            <button onClick={saveAll} className="text-xs px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded text-white font-medium">
              Save {changed} change{changed > 1 ? 's' : ''}
            </button>
          )}
          {saved && <span className="text-xs text-green-400">Saved!</span>}
        </div>

        <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-gray-500 text-left">
                <th className="px-4 py-2 font-medium">Key</th>
                <th className="px-4 py-2 font-medium">Value</th>
                <th className="px-4 py-2 font-medium text-gray-600">Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.key} className={`border-b border-gray-800/50 hover:bg-gray-800/30 ${edits[r.key] !== undefined ? 'bg-indigo-950/20' : ''}`}>
                  <td className="px-4 py-2 font-mono text-xs text-indigo-300">{r.key}</td>
                  <td className="px-4 py-2">
                    <input
                      type="number"
                      step="any"
                      defaultValue={r.value}
                      onChange={e => setEdits(prev => ({ ...prev, [r.key]: Number(e.target.value) }))}
                      className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 w-32 focus:outline-none focus:border-indigo-500"
                    />
                    {edits[r.key] !== undefined && (
                      <span className="text-xs text-amber-400 ml-2">was {r.value}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-xs text-gray-500">{r.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-gray-900 rounded-lg border border-gray-800 p-4 text-sm text-gray-400 space-y-2">
          <div className="font-semibold text-gray-300 mb-2">How projections use these values</div>
          <div>• <code className="text-indigo-300 text-xs">collection_rate_base/stretch</code> multiplies signed cash value → projected collected cash</div>
          <div>• <code className="text-indigo-300 text-xs">stage_prob_*</code> weights open pipeline deals for weighted cash projection</div>
          <div>• <code className="text-indigo-300 text-xs">cash_target_base/stretch</code> sets the goal bars on the dashboard</div>
          <div>• <code className="text-indigo-300 text-xs">warm_*/cold_*</code> drive the scenario model (not yet wired into live pipeline — reflects next-edition planning)</div>
          <div className="text-xs text-gray-600 mt-2">All values marked [A] are assumptions. The dataset has no spend, receipt or city data.</div>
        </div>
      </div>
    </Shell>
  );
}
