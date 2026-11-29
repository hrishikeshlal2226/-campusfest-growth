'use client';
import { useState, useRef, useEffect } from 'react';
import { ArrowUp, Check, CircleAlert, Sparkles, Wrench, X } from 'lucide-react';
import { api, emitDataChanged, errorMessage, humanize, jsonBody, toast } from './client';
import { Button, cx } from './ui';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  /** UI-only flag for error replies; never sent to the backend. */
  error?: boolean;
}

interface PendingAction {
  id: string;
  action_type: string;
  description: string;
  payload: string;
}

function renderMarkdown(text: string) {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let html = escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^### (.+)$/gm, '<h4>$1</h4>')
    .replace(/^## (.+)$/gm, '<h3>$1</h3>')
    .replace(/^# (.+)$/gm, '<h3>$1</h3>');

  // Wrap consecutive list items in <ul>
  html = html.replace(/((?:^- .+$\n?)+)/gm, (block) => {
    const items = block.trim().replace(/^- (.+)$/gm, '<li>$1</li>');
    return `<ul>${items}</ul>`;
  });

  // Wrap remaining text blocks in paragraphs
  html = html
    .split(/\n\n+/)
    .map(chunk => chunk.trim())
    .filter(Boolean)
    .map(chunk => chunk.startsWith('<') ? chunk : `<p>${chunk.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  return html;
}

function prettyPayload(payload: string) {
  try { return JSON.stringify(JSON.parse(payload), null, 2); } catch { return payload; }
}

const SUGGESTIONS = [
  'How are we tracking vs stretch target?',
  'Where is the bottleneck?',
  'Scale or stop which campaigns?',
  'Cold vs warm breakdown',
  'Project cash by festival date',
  'What assumptions drive the projection?',
];

export default function ChatPanel({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: 'Hi! I\'m the AI Analyst. I can answer questions about the sponsorship pipeline, run projections, identify bottlenecks, and propose tasks. All answers come from live database queries.\n\nTry: *"How are we tracking against the stretch cash target?"*' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [toolCalls, setToolCalls] = useState<{ tool: string; input: Record<string, unknown> }[]>([]);
  const [showTools, setShowTools] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading, pendingActions]);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg: Message = { role: 'user', content: input };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setLoading(true);
    setToolCalls([]);

    try {
      // Convert messages to API format (skip the initial assistant greeting; drop UI-only error replies)
      const apiMessages = newMessages
        .slice(1)
        .filter(m => !m.error)
        .map(m => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/chat', jsonBody('POST', { messages: apiMessages }));
      let data: { content?: string; error?: string; toolCalls?: { tool: string; input: Record<string, unknown> }[]; pendingActions?: PendingAction[] } = {};
      try { data = await res.json(); } catch { data = { error: `Request failed (${res.status})` }; }
      if (data.error || !res.ok) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.error ?? `Request failed (${res.status})`, error: true }]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: data.content ?? '' }]);
        if (data.toolCalls?.length) setToolCalls(data.toolCalls);
        if (data.pendingActions?.length) setPendingActions(data.pendingActions);
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Network error — please try again.', error: true }]);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (id: string, decision: 'confirm' | 'reject') => {
    setActionBusy(id);
    try {
      const data = await api<{ ok: boolean; executed: string | null }>(`/api/actions/${id}`, jsonBody('POST', { decision }));
      setPendingActions(prev => prev.filter(a => a.id !== id));
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: decision === 'confirm'
          ? `✅ Action confirmed and executed: ${data.executed}`
          : '❌ Action rejected — no changes made.'
      }]);
      if (decision === 'confirm') {
        emitDataChanged();
        toast(`Action executed: ${humanize(data.executed ?? 'action')}`);
      } else {
        toast('Proposed action rejected', 'info');
      }
    } catch (e) {
      toast(`Couldn't ${decision} action: ${errorMessage(e)}`, 'error');
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-obsidian/[.06] px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-forest ring-1 ring-inset ring-white/10">
            <Sparkles className="size-4 text-champagne" strokeWidth={1.75} aria-hidden />
          </span>
          <div className="leading-tight">
            <div className="text-[13px] font-semibold tracking-[-0.01em] text-obsidian">AI Analyst</div>
            <div className="text-[11px] text-muted">Answers from live database queries</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost" size="xs"
            onClick={() => setShowTools(v => !v)}
            aria-pressed={showTools}
            icon={<Wrench className="size-3" aria-hidden />}
            className={showTools ? 'bg-stone/70 text-obsidian' : ''}
          >
            {showTools ? 'Hide tools' : 'Tools used'}{toolCalls.length > 0 && <span className="tnum text-muted">· {toolCalls.length}</span>}
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close AI Analyst"><X className="size-4" /></Button>
        </div>
      </div>

      {showTools && (
        <div className="max-h-36 overflow-y-auto border-b border-obsidian/[.06] bg-stone/40 px-4 py-2.5 font-mono text-[11px] text-graphite">
          {toolCalls.length === 0 ? (
            <div className="text-muted font-sans text-xs">No tools were called for the last reply.</div>
          ) : toolCalls.map((tc, i) => (
            <div key={i} className="truncate py-0.5">
              <span className="text-forest font-medium">{tc.tool}</span>
              <span className="text-muted">({JSON.stringify(tc.input).slice(0, 80)})</span>
            </div>
          ))}
        </div>
      )}

      {/* Conversation */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            {m.role === 'user' ? (
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-forest px-3.5 py-2 text-[13px] leading-relaxed text-ivory shadow-[inset_0_1px_0_rgba(255,255,255,.08)] whitespace-pre-wrap break-words">
                {m.content}
              </div>
            ) : m.error ? (
              <div role="alert" className="flex max-w-[92%] items-start gap-2 rounded-2xl rounded-bl-md border border-critical/25 bg-critical/[.06] px-3.5 py-2.5 text-[13px] text-critical-ink">
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span className="break-words">{m.content}</span>
              </div>
            ) : (
              <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-white px-3.5 py-2.5 text-[13px] text-graphite shadow-card">
                <div className="chat-message break-words" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content) }} />
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-line bg-white px-3.5 py-2.5 text-[13px] text-muted shadow-card">
              <span className="flex gap-1" aria-hidden>
                {[0, 1, 2].map(d => <span key={d} className="size-1.5 rounded-full bg-champagne animate-pulse" style={{ animationDelay: `${d * 160}ms` }} />)}
              </span>
              Querying the pipeline…
            </div>
          </div>
        )}

        {pendingActions.map(a => (
          <div key={a.id} className="overflow-hidden rounded-xl border border-warning/35 bg-white shadow-card">
            <div className="flex items-center justify-between gap-2 border-b border-warning/20 bg-warning/[.08] px-3.5 py-2">
              <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-warning-ink">Proposed action</span>
              <span className="text-[11px] text-muted">{humanize(a.action_type)}</span>
            </div>
            <div className="space-y-2.5 px-3.5 py-3">
              <div className="text-[13px] text-obsidian">{a.description}</div>
              <pre className="max-h-40 overflow-auto rounded-lg bg-stone/50 p-2.5 font-mono text-[11px] leading-relaxed text-graphite">{prettyPayload(a.payload)}</pre>
              <div className="flex gap-2">
                <Button variant="primary" size="xs" icon={<Check className="size-3" />} loading={actionBusy === a.id} disabled={!!actionBusy} onClick={() => handleAction(a.id, 'confirm')}>Confirm</Button>
                <Button variant="danger" size="xs" icon={<X className="size-3" />} disabled={!!actionBusy} onClick={() => handleAction(a.id, 'reject')}>Reject</Button>
              </div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-obsidian/[.06] px-3 pb-3 pt-2.5">
        <div className="-mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {SUGGESTIONS.map(q => (
            <button
              key={q}
              type="button"
              onClick={() => { setInput(q); inputRef.current?.focus(); }}
              className="shrink-0 rounded-full border border-line bg-white/80 px-2.5 py-1 text-[11px] text-graphite transition-colors hover:border-line-strong hover:text-obsidian cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2 rounded-xl border border-line bg-white p-1.5 shadow-[inset_0_1px_1px_rgba(23,27,26,.03)] focus-within:border-forest/40 focus-within:ring-[3px] focus-within:ring-forest/10 transition-[border-color,box-shadow]">
          <textarea
            ref={inputRef}
            value={input}
            rows={1}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask about the pipeline…"
            aria-label="Message the AI Analyst"
            className="max-h-32 min-h-[32px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[13px] text-obsidian placeholder:text-muted/80 focus:outline-none"
          />
          <Button
            variant="primary"
            size="icon-sm"
            className="size-8"
            onClick={send}
            disabled={loading || !input.trim()}
            aria-label="Send message"
          >
            <ArrowUp className="size-4" />
          </Button>
        </div>
        <div className="mt-1.5 px-1 text-[10px] text-muted">Enter to send · Shift+Enter for a new line</div>
      </div>
    </div>
  );
}
