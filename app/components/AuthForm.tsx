'use client';

import { CircleCheck, History, Layers, Loader, ShieldCheck, Workflow } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

type Mode = 'login' | 'signup';

const COPY: Record<Mode, { heading: string; lead: string; submit: string; switchText: string; switchLink: string; switchHref: string }> = {
  login: {
    heading: 'Sign in',
    lead: 'Open your problem statements and agent runs.',
    submit: 'Sign in',
    switchText: 'New to TriNexus AI?',
    switchLink: 'Create an account',
    switchHref: '/signup',
  },
  signup: {
    heading: 'Create your account',
    lead: 'Your problem statements, agent versions and approvals are saved to your account.',
    submit: 'Create account',
    switchText: 'Already have an account?',
    switchLink: 'Sign in',
    switchHref: '/login',
  },
};

const FEATURES = [
  { Icon: Workflow, title: '14 delivery agents', text: 'From requirements and architecture to sprint plans and release roadmaps.' },
  { Icon: ShieldCheck, title: '7 security agents', text: 'Functional, regression and OWASP-based security validation of your own app.' },
  { Icon: CircleCheck, title: 'You approve every step', text: 'Approved reports feed the next agent, so IDs and estimates stay consistent.' },
  { Icon: History, title: 'Everything is versioned', text: 'Every run, review and prompt change is kept, so you can always go back.' },
];

// Only same-site paths are allowed as the post-login destination.
function safeNext(next?: string) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export default function AuthForm({ mode, next }: { mode: Mode; next?: string }) {
  const router = useRouter();
  const copy = COPY[mode];
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'signup' ? { name, email, password } : { email, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
      router.replace(safeNext(next));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <main className="authPage">
      <section className="authPanel" aria-label="About TriNexus AI">
        <div className="authBrand">
          <Layers size={28} aria-hidden />
          <span>TriNexus AI</span>
        </div>
        <h2>AI agents for software delivery and security validation</h2>
        <ul className="authFeatures">
          {FEATURES.map(({ Icon, title, text }) => (
            <li key={title}>
              <span className="authFeatureIcon">
                <Icon size={18} aria-hidden />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{text}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="authFormSide">
        <div className="card authCard">
          <div className="authBrand compact">
            <Layers size={24} aria-hidden />
            <span>TriNexus AI</span>
          </div>
          <h1>{copy.heading}</h1>
          <p className="lead">{copy.lead}</p>
          <form onSubmit={submit} noValidate>
            {mode === 'signup' && (
              <label className="field">
                <strong>Name</strong>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
              </label>
            )}
            <label className="field">
              <strong>Email</strong>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>
            <label className="field">
              <strong>Password</strong>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
              {mode === 'signup' && <span className="hint">At least 8 characters.</span>}
            </label>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="primary startBtn" disabled={busy}>
              {busy && <Loader size={18} className="spin" aria-hidden />} {copy.submit}
            </button>
          </form>
          <p className="authSwitch">
            {copy.switchText} <Link href={copy.switchHref}>{copy.switchLink}</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
