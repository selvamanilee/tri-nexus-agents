import { Compass } from 'lucide-react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="authPage single">
      <section className="card emptyCard emptyHero">
        <span className="iconTile large tone-blue">
          <Compass size={26} aria-hidden />
        </span>
        <h2>We couldn’t find that page</h2>
        <p>It may have been deleted, or it belongs to another account.</p>
        <Link href="/dashboard" className="button primary">
          Go to the dashboard
        </Link>
      </section>
    </main>
  );
}
