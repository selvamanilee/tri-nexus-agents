'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  }

  return (
    <button type="button" className="ghost signOut" onClick={signOut} disabled={busy} title="Sign out" aria-label="Sign out">
      <LogOut size={16} aria-hidden /> <span className="btnLabel">Sign out</span>
    </button>
  );
}
