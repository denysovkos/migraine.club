'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Input } from '@/components/ui/input';

type Account = { id: string; role: string };

const ROLES = ['user', 'moderator', 'admin'] as const;
const isAssignable = (role: string) => (ROLES as readonly string[]).includes(role);

/** The accounts and their roles, newest first. */
export function UserRoles() {
  const t = useTranslations('Admin.users');
  const tAdmin = useTranslations('Admin');
  const [search, setSearch] = useState('');
  const [accounts, setAccounts] = useState<Account[] | 'loading' | 'forbidden' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    const load = async () => {
      const res = await fetch(`/api/moderation/users?${new URLSearchParams({ search })}`, { cache: 'no-store', signal: abort.signal });
      if (res.status === 401 || res.status === 403) {
        return 'forbidden' as const;
      }
      return res.ok ? ((await res.json()).users as Account[]) : 'error' as const;
    };
    // Not on every key stroke: opening the list is written to the staff log.
    const timer = setTimeout(() => {
      load().catch(() => 'error' as const).then((result) => {
        if (!abort.signal.aborted) {
          setAccounts(result);
        }
      });
    }, search ? 300 : 0);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [search]);

  const changeRole = async (userId: string, role: string) => {
    setSaving(true);
    setSaveFailed(false);
    const ok = await fetch('/api/moderation/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, role }),
    }).then(res => res.ok, () => false);
    if (ok) {
      setAccounts(list => Array.isArray(list) ? list.map(a => a.id === userId ? { ...a, role } : a) : list);
    }
    setSaveFailed(!ok);
    setSaving(false);
  };

  if (accounts === 'forbidden') {
    return <p className="rounded-2xl border bg-card p-4 text-sm">{tAdmin('forbidden')}</p>;
  }

  return (
    <div className="space-y-4">
      <Input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label={t('search')} placeholder={t('search')} />
      {saveFailed && <p role="alert" className="text-sm text-destructive">{t('save_error')}</p>}
      {accounts === 'loading' && <div className="h-24 animate-pulse rounded-2xl bg-muted" />}
      {accounts === 'error' && <p role="alert" className="rounded-2xl border bg-card p-4 text-sm">{t('load_error')}</p>}
      {Array.isArray(accounts) && accounts.length === 0 && (
        <p className="rounded-2xl border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">{t('empty')}</p>
      )}
      {Array.isArray(accounts) && accounts.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {accounts.map(({ id, role }) => (
            <li key={id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="min-w-0 break-all text-sm">{id}</span>
              <select
                aria-label={t('role', { id })}
                value={role}
                disabled={saving}
                onChange={e => changeRole(id, e.target.value)}
                className="flex h-9 shrink-0 rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {/* A doctor's role is given by the verification, not here. */}
                {!isAssignable(role) && <option value={role} disabled>{role}</option>}
                {ROLES.map(r => <option key={r} value={r}>{t(`role_${r}`)}</option>)}
              </select>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
