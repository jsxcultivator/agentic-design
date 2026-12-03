'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Activity, Bot, Cpu, FolderKanban, Image as ImageIcon, KeyRound, LayoutDashboard, Settings, Shapes } from 'lucide-react';
import { useConnection } from '@/lib/connection';
import { ConnectScreen } from './connect-screen';
import { Spinner, cx } from './ui';

const NAV: { href: string; label: string; icon: typeof Shapes; group: 'work' | 'setup' }[] = [
  { href: '/', label: 'Overview', icon: LayoutDashboard, group: 'work' },
  { href: '/designs', label: 'Designs', icon: Shapes, group: 'work' },
  { href: '/assets', label: 'Assets', icon: ImageIcon, group: 'work' },
  { href: '/tasks', label: 'Tasks', icon: Activity, group: 'work' },
  { href: '/projects', label: 'Projects', icon: FolderKanban, group: 'work' },
  { href: '/connect', label: 'Agents', icon: Bot, group: 'setup' },
  { href: '/keys', label: 'API keys', icon: KeyRound, group: 'setup' },
  { href: '/providers', label: 'Providers', icon: Cpu, group: 'setup' },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Mark() {
  // An artboard with its selection handles: the studio's one recurring motif.
  return (
    <svg viewBox="0 0 28 28" className="size-7" aria-hidden>
      <rect x="7" y="7" width="14" height="14" rx="1.5" fill="#ffffff" />
      <rect x="4.75" y="4.75" width="18.5" height="18.5" fill="none" stroke="#8fa3ff" strokeWidth="1.5" />
      {[
        [2.5, 2.5],
        [20.5, 2.5],
        [2.5, 20.5],
        [20.5, 20.5],
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="5" height="5" fill="#17191e" stroke="#8fa3ff" strokeWidth="1.5" />
      ))}
    </svg>
  );
}

function RailLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Shapes; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'group flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10.5px] leading-none font-medium transition-colors focus-visible:outline-white',
        active ? 'bg-white/12 text-white' : 'text-white/55 hover:bg-white/6 hover:text-white',
      )}
    >
      <Icon className={cx('size-[18px]', active && 'text-[#9fb2ff]')} strokeWidth={1.75} aria-hidden />
      {label}
    </Link>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  const { status, me } = useConnection();
  const pathname = usePathname();

  if (status === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center gap-2 text-[13px] text-muted" role="status">
        <Spinner /> Checking your connection
      </div>
    );
  }
  if (status !== 'connected' || !me) return <ConnectScreen />;

  const project = me.project;
  return (
    <div className="flex h-screen min-w-[1000px] overflow-hidden">
      <nav aria-label="Main" className="flex w-[72px] shrink-0 flex-col items-center bg-rail px-1.5 py-3">
        <Link href="/" aria-label="Design Studio overview" className="mb-3 flex size-10 items-center justify-center rounded-lg focus-visible:outline-white">
          <Mark />
        </Link>
        <div className="flex w-full flex-col gap-0.5">
          {NAV.filter((n) => n.group === 'work').map((n) => (
            <RailLink key={n.href} {...n} active={isActive(pathname, n.href)} />
          ))}
        </div>
        <div className="my-2.5 h-px w-8 bg-white/14" />
        <div className="flex w-full flex-col gap-0.5">
          {NAV.filter((n) => n.group === 'setup').map((n) => (
            <RailLink key={n.href} {...n} active={isActive(pathname, n.href)} />
          ))}
        </div>
        <div className="mt-auto flex w-full flex-col items-center gap-1.5">
          <Link
            href="/projects"
            title={`Project: ${project.name}. Click to switch.`}
            className="flex size-9 items-center justify-center rounded-full bg-white/12 font-display text-[13px] font-semibold text-white hover:bg-white/20 focus-visible:outline-white"
          >
            {project.name.trim().slice(0, 2).toUpperCase() || 'P'}
          </Link>
          <RailLink href="/settings" label="Settings" icon={Settings} active={isActive(pathname, '/settings')} />
        </div>
      </nav>
      <main className="min-w-0 flex-1 overflow-hidden bg-subtle">{children}</main>
    </div>
  );
}
