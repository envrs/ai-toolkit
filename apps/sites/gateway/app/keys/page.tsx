import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignOutButton } from '@/components/sign-out-button';
import { auth } from '@/lib/auth';
import { DatabaseKeyStore } from '@/lib/keys';
import { KeyManager } from './key-manager';

export const metadata: Metadata = {
  title: 'API keys — AI Gateway',
  description: 'Create, inspect, and revoke your AI Gateway API keys.',
};

export default async function KeysPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect('/sign-in?next=%2Fkeys');

  const keys = await new DatabaseKeyStore().listForOwner(session.user.id);

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link href="/" className="brand" aria-label="AI Gateway home">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>AI Gateway</span>
        </Link>
        <nav className="topnav" aria-label="Main navigation">
          <Link href="/models">Models</Link>
          <Link href="/keys" aria-current="page">
            API keys
          </Link>
          <Link href="/#quickstarts">Quickstarts</Link>
        </nav>
        <div className="account-actions">
          <span className="account-email">{session.user.email}</span>
          <SignOutButton />
        </div>
      </header>

      <main className="dashboard keys-dashboard">
        <div className="page-heading keys-page-heading">
          <div>
            <p className="eyebrow">Workspace settings</p>
            <h1>API keys</h1>
            <p className="page-lede">
              Create and revoke credentials for your applications. Each key is
              scoped to this account and can be retired independently.
            </p>
          </div>
          <Link className="button button-secondary" href="/">
            Back to overview
          </Link>
        </div>
        <KeyManager keys={keys} />
      </main>
    </div>
  );
}
