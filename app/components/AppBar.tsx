import { Bell, Bot, BookOpen, FolderKanban, Search, Settings } from 'lucide-react';
import Link from 'next/link';
import type { Shell } from '../../lib/shell';
import SignOutButton from './SignOutButton';

export type AppSection = 'projects' | 'agents' | 'knowledge' | 'settings';

const MENU: { id: AppSection; label: string; href: string; Icon: typeof Bot }[] = [
  { id: 'projects', label: 'Projects', href: '/dashboard', Icon: FolderKanban },
  { id: 'agents', label: 'Agents', href: '/agents', Icon: Bot },
  { id: 'knowledge', label: 'Knowledge', href: '/knowledge', Icon: BookOpen },
  { id: 'settings', label: 'Settings', href: '/settings', Icon: Settings },
];

export function initials(name: string) {
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

function Logo() {
  return (
    <svg className="logoMark" viewBox="0 0 32 32" aria-hidden>
      <path d="M16 3 29 27H3Z" fill="currentColor" />
      <path d="M16 12 22.5 24h-13Z" fill="#fff" opacity="0.9" />
    </svg>
  );
}

export function AppBar({ shell, active, query = '' }: { shell?: Shell; active?: AppSection; query?: string }) {
  return (
    <header className="appBar">
      <Link href="/dashboard" className="brand">
        <Logo />
        <span className="brandText">
          <span className="brandName">TriNexus AI</span>
          <span className="brandTag">Multi-Agent Project Delivery Workspace</span>
        </span>
      </Link>

      <nav className="topNav" aria-label="Main menu">
        {MENU.map(({ id, label, href, Icon }) => (
          <Link key={id} href={href} className={active === id ? 'on' : ''} aria-current={active === id ? 'page' : undefined}>
            <Icon size={16} aria-hidden /> {label}
          </Link>
        ))}
      </nav>

      {shell && (
        <div className="appBarActions">
          <form action="/dashboard" className="topSearch" role="search">
            <Search size={16} aria-hidden />
            <input type="search" name="q" defaultValue={query} placeholder="Search projects…" aria-label="Search projects" />
          </form>
          <Link
            href="/dashboard?view=review"
            className="bell"
            title={shell.reviewCount ? `${shell.reviewCount} version${shell.reviewCount === 1 ? '' : 's'} awaiting your review` : 'Nothing awaiting review'}
            aria-label={`${shell.reviewCount} versions awaiting review`}
          >
            <Bell size={18} aria-hidden />
            {shell.reviewCount > 0 && <span className="bellBadge">{shell.reviewCount > 99 ? '99+' : shell.reviewCount}</span>}
          </Link>
          <span className="userChip" title={shell.name}>
            <span className="avatar" aria-hidden>
              {initials(shell.name)}
            </span>
            <span className="userText">
              <span className="userName">{shell.name}</span>
              <span className="userRole">{shell.role === 'admin' ? 'Admin' : 'Member'}</span>
            </span>
          </span>
          <SignOutButton />
        </div>
      )}
    </header>
  );
}
