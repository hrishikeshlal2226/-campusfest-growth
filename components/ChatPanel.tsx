'use client';
import { useState, useRef, useEffect } from 'react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface PendingAction {
  id: string;
  action_type: string;
  description: string;
  payload: string;
}

function renderMarkdown(text: string) {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Process inline formatting
  let html = escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code class="bg-gray-700 px-1 rounded text-xs">$1</code>')
    .replace(/^### (.+)$/gm, '<h4 class="font-semibold text-gray-200 mt-2 mb-1">$1</h4>')
    .replace(/^## (.+)$/gm, '<h3 class="font-semibold text-gray-100 mt-3 mb-1">$1</h3>')
    .replace(/^# (.+)$/gm, '<h3 class="font-bold text-gray-100 mt-3 mb-1">$1</h3>');

  // Wrap consecutive list items in <ul>
  html = html.replace(/((?:^- .+$\n?)+)/gm, (block) => {
    const items = block.trim().replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>');
    return `<ul class="my-1 space-y-0.5">${items}</ul>`;
  });

  // Wrap remaining text blocks in paragraphs
  html = html
    .split(/\n\n+/)
    .map(chunk => chunk.trim())
    .filter(Boolean)
    .map(chunk => chunk.startsWith('<') ? chunk : `<p class="mb-1">${chunk.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  return html;
}

export default function ChatPanel({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: 'Hi! I\'m the AI Analyst. I can answer questions about the sponsorship pipeline, run projections, identify bottlenecks, and propose tasks. All answers come from live database queries.\n\nTry: *"How are we tracking against the stretch cash target?"*' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [toolCalls, setToolCalls] = useState<{ tool: string; input: Record<string, unknown> }[]>([]);
  const [showTools, setShowTools] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg: Message = { role: 'user', content: input };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setLoading(true);
    setToolCalls([]);

    try {
      // Convert messages to API format (skip the initial assistant greeting)
      const apiMessages = newMessages
        .slice(1) // skip static greeting
        .map(m => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });
      const data = await res.json();
      if (data.error) {
        setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${data.error}` }]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: data.content }]);
        if (data.toolCalls?.length) setToolCalls(data.toolCalls);
        if (data.pendingActions?.length) setPendingActions(data.pendingActions);
      }
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Network error — please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (id: string, decision: 'confirm' | 'reject') => {
    const res = await fetch(`/api/actions/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    const data = await res.json();
    setPendingActions(prev => prev.filter(a => a.id !== id));
    setMessages(prev => [...prev, {
      role: 'assistant',
      content: decision === 'confirm'
        ? `✅ Action confirmed and executed: ${data.executed}`
        : '❌ Action rejected — no changes made.'
    }]);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
        <span className="text-sm font-semibold text-indigo-300">AI Analyst</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowTools(v => !v)} className="text-xs text-gray-500 hover:text-gray-300">
            {showTools ? 'Hide tools' : 'Tools used'}
          </button>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-200 text-lg leading-none">&times;</button>
        </div>
      </div>

      {showTools && toolCalls.length > 0 && (
        <div className="bg-gray-950 border-b border-gray-700 p-3 text-xs font-mono text-gray-400 max-h-32 overflow-y-auto">
          {toolCalls.map((tc, i) => (
            <div key={i} className="mb-1">
              <span className="text-indigo-400">{tc.tool}</span>({JSON.stringify(tc.input).slice(0, 80)})
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[90%] rounded-lg px-3 py-2 text-sm ${m.role === 'user' ? 'bg-indigo-700 text-white' : 'bg-gray-800 text-gray-100'}`}>
              {m.role === 'assistant' ? (
                <div
                  className="chat-message"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content) }}
                />
              ) : m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-gray-800 rounded-lg px-3 py-2 text-sm text-gray-400 animate-pulse">Thinking…</div>
          </div>
        )}
        {pendingActions.map(a => (
          <div key={a.id} className="border border-amber-700 rounded-lg p-3 bg-amber-950/40 text-sm">
            <div className="text-amber-300 font-medium mb-1">Proposed Action</div>
            <div className="text-gray-300 mb-2 text-xs">{a.description}</div>
            <div className="text-xs text-gray-500 mb-3 font-mono bg-gray-900 p-2 rounded overflow-x-auto">{a.payload}</div>
            <div className="flex gap-2">
              <button onClick={() => handleAction(a.id, 'confirm')} className="px-3 py-1 bg-green-700 hover:bg-green-600 rounded text-xs font-medium">Confirm</button>
              <button onClick={() => handleAction(a.id, 'reject')} className="px-3 py-1 bg-red-800 hover:bg-red-700 rounded text-xs font-medium">Reject</button>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="p-3 border-t border-gray-700">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask about the pipeline…"
            className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={send}
            disabled={loading || !input.trim()}
            className="px-3 py-2 bg-indigo-700 hover:bg-indigo-600 disabled:opacity-50 rounded text-sm font-medium transition-colors"
          >
            Send
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {[
            'How are we tracking vs stretch target?',
            'Where is the bottleneck?',
            'Scale or stop which campaigns?',
            'Cold vs warm breakdown',
            'Project cash by festival date',
            'What assumptions drive the projection?',
          ].map(q => (
            <button key={q} onClick={() => setInput(q)} className="text-xs px-2 py-0.5 rounded bg-gray-800 text-gray-400 hover:text-gray-200 border border-gray-700">
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
