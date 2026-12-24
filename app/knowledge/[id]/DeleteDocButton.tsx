'use client';

import { Loader, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function DeleteDocButton({ id, name, linked }: { id: string; name: string; linked: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    const impact = linked
      ? ` ${linked} linked project${linked === 1 ? '' : 's'} will stop retrieving from it; versions already produced are kept.`
      : '';
    if (!window.confirm(`Delete “${name}” from your knowledge library?${impact}`)) return;
    setBusy(true);
    setError('');
    const response = await fetch(`/api/knowledge/${id}`, { method: 'DELETE' });
    if (response.ok) {
      router.replace('/knowledge');
      router.refresh();
    } else {
      setError('Could not delete the document.');
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="ghost dangerText" onClick={remove} disabled={busy}>
        {busy ? <Loader size={16} className="spin" aria-hidden /> : <Trash2 size={16} aria-hidden />} Delete document
      </button>
      {error && (
        <span className="error small" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
