'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LayoutDashboard, ListChecks, Megaphone, Menu, SlidersHorizontal, Sparkles, SquareKanban, X } from 'lucide-react';
import ChatPanel from './ChatPanel';
import { Toaster, cx } from './ui';

const NAV = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/campaigns', label: 'Campaigns', icon: Megaphone },
  { href: '/pipeline', label: 'Pipeline', icon: SquareKanban },
  { href: '/tasks', label: 'Tasks', icon: ListChecks },
  { href: '/assumptions', label: 'Assumptions', icon: SlidersHorizontal },
];

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="relative grid size-8 place-items-center rounded-lg bg-forest ring-1 ring-inset ring-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,.08)]">
        <span className="text-[13px] font-semibold tracking-[-0.02em] text-champagne">G</span>
      </div>
      <div className="leading-tight">
        <div className="text-[13px] font-semibold tracking-[-0.01em] text-ivory">Growth Center</div>
        <div className="text-[11px] text-ivory/45">CampusFest Sponsorship</div>
      </div>
    </div>
  );
}

function NavList({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Primary" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cx(
              'group relative flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] transition-[background-color,color] duration-150',
              active ? 'bg-white/[.07] text-ivory font-medium shadow-[inset_0_1px_0_rgba(255,255,255,.05)]' : 'text-ivory/55 hover:text-ivory/90 hover:bg-white/[.04]',
            )}
          >
            <span className={cx('absolute left-0 top-2 bottom-2 w-[2px] rounded-full transition-opacity', active ? 'bg-champagne opacity-100' : 'opacity-0')} aria-hidden />
            <Icon className={cx('size-4 shrink-0', active ? 'text-champagne' : 'text-ivory/45 group-hover:text-ivory/75')} strokeWidth={1.75} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [chatOpen, setChatOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const current = NAV.find(n => n.href === pathname)?.label ?? 'Growth Center';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      setNavOpen(false);
      setChatOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col bg-obsidian lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_0%_0%,rgba(38,58,49,.55),transparent_70%)]" aria-hidden />
        <div className="relative flex h-full flex-col px-3 py-5">
          <div className="px-2 pb-6"><Brand /></div>
          <div className="px-3 pb-2 text-[10px] font-medium uppercase tracking-[0.18em] text-ivory/30">Workspace</div>
          <NavList pathname={pathname} />
          <div className="mt-auto space-y-3">
            <button
              type="button"
              onClick={() => setChatOpen(v => !v)}
              aria-pressed={chatOpen}
              className={cx(
                'group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ring-1 ring-inset transition-[background-color,box-shadow] duration-150 cursor-pointer',
                chatOpen ? 'bg-forest ring-champagne/30' : 'bg-white/[.04] ring-white/[.07] hover:bg-white/[.07]',
              )}
            >
              <span className="grid size-8 place-items-center rounded-lg bg-champagne/15 ring-1 ring-inset ring-champagne/25">
                <Sparkles className="size-4 text-champagne" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-ivory">{chatOpen ? 'Close AI Analyst' : 'AI Analyst'}</span>
                <span className="block text-[11px] text-ivory/45">Ask the live pipeline</span>
              </span>
            </button>
            <div className="px-3 text-[11px] text-ivory/30">CampusFest 2025 season</div>
          </div>
        </div>
      </aside>

      {/* Mobile / tablet drawer */}
      {navOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-obsidian/35 animate-fade-in" onClick={() => setNavOpen(false)} aria-hidden />
          <div className="glass-dark scroll-dark absolute inset-y-2 left-2 flex w-[260px] flex-col rounded-2xl px-3 py-4 animate-slide-in" role="dialog" aria-label="Navigation">
            <div className="flex items-center justify-between px-2 pb-6">
              <Brand />
              <button type="button" onClick={() => setNavOpen(false)} className="grid size-8 place-items-center rounded-lg text-ivory/60 hover:bg-white/10 hover:text-ivory cursor-pointer" aria-label="Close navigation">
                <X className="size-4" />
              </button>
            </div>
            <NavList pathname={pathname} onNavigate={() => setNavOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-h-dvh lg:pl-[232px]">
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Glass top bar */}
          <header className="glass-bar sticky top-0 z-30">
            <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-10">
              <button type="button" onClick={() => setNavOpen(true)} className="grid size-9 place-items-center rounded-lg text-graphite hover:bg-stone/70 lg:hidden cursor-pointer" aria-label="Open navigation">
                <Menu className="size-[18px]" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-[13px]">
                <span className="hidden text-muted sm:inline">CampusFest 2025</span>
                <span className="hidden text-line-strong sm:inline" aria-hidden>/</span>
                <span className="truncate font-medium text-obsidian">{current}</span>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChatOpen(v => !v)}
                  aria-pressed={chatOpen}
                  className={cx(
                    'glass inline-flex h-9 items-center gap-2 rounded-full pl-3 pr-3.5 text-[13px] font-medium transition-[background-color,color] duration-150 cursor-pointer',
                    chatOpen ? 'text-forest' : 'text-obsidian hover:text-forest',
                  )}
                >
                  <Sparkles className="size-4 text-champagne-deep" strokeWidth={1.75} aria-hidden />
                  <span>{chatOpen ? 'Close AI' : 'AI Analyst'}</span>
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-9">
            {children}
          </main>
        </div>

        {/* AI assistant — glass sheet: overlay on small screens, docked column on xl */}
        {chatOpen && (
          <>
            <div className="fixed inset-0 z-40 bg-obsidian/25 animate-fade-in xl:hidden" onClick={() => setChatOpen(false)} aria-hidden />
            <aside
              aria-label="AI Analyst"
              className="fixed inset-y-0 right-0 z-50 w-full p-2 sm:w-[420px] xl:sticky xl:top-0 xl:z-20 xl:h-dvh xl:shrink-0 xl:p-3 xl:pl-0 animate-slide-in"
            >
              <div className="glass-strong glass-edge flex h-full flex-col overflow-hidden rounded-2xl">
                <ChatPanel onClose={() => setChatOpen(false)} />
              </div>
            </aside>
          </>
        )}
      </div>

      <Toaster />
    </div>
  );
}
