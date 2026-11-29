'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import ChatPanel from './ChatPanel';

const NAV = [
  { href: '/', label: 'Dashboard' },
  { href: '/campaigns', label: 'Campaigns' },
  { href: '/pipeline', label: 'Pipeline' },
  { href: '/tasks', label: 'Tasks' },
  { href: '/assumptions', label: 'Assumptions' },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [chatOpen, setChatOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-48 shrink-0 bg-gray-900 border-r border-gray-800 flex flex-col">
        <div className="p-4 border-b border-gray-800">
          <div className="text-sm font-bold text-indigo-400 leading-tight">Growth Center</div>
          <div className="text-xs text-gray-500 mt-0.5">CampusFest Sponsorship</div>
        </div>
        <nav className="flex-1 py-2">
          {NAV.map(n => (
            <Link
              key={n.href}
              href={n.href}
              className={`block px-4 py-2 text-sm transition-colors ${pathname === n.href ? 'bg-indigo-900/50 text-indigo-300 font-medium' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-800">
          <button
            onClick={() => setChatOpen(v => !v)}
            className="w-full text-xs py-1.5 px-3 rounded bg-indigo-700 hover:bg-indigo-600 text-white font-medium transition-colors"
          >
            {chatOpen ? 'Close AI' : 'AI Analyst'}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>

      {/* Chat panel */}
      {chatOpen && (
        <div className="w-96 shrink-0 border-l border-gray-800 flex flex-col bg-gray-900">
          <ChatPanel onClose={() => setChatOpen(false)} />
        </div>
      )}
    </div>
  );
}
