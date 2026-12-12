import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignOutButton } from '@/components/sign-out-button';
import { auth } from '@/lib/auth';
import { DatabaseKeyStore } from '@/lib/keys';
import { getOrganizationAccess, listUserOrganizations } from '@/lib/teams';
import { KeyManager } from './key-manager';

export const metadata: Metadata = {
  title: 'API keys — AI Gateway',
  description: 'Create, inspect, and revoke your AI Gateway API keys.',
};

export default async function KeysPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string | string[] }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect('/sign-in?next=%2Fkeys');

  const query = await searchParams;
  const requestedOrganizationId = Array.isArray(query.organizationId)
    ? query.organizationId[0]
    : query.organizationId;
  const organizations = await listUserOrganizations(session.user.id);
  let organization: { id: string; name: string; role: string } | null = null;
  let canManageKeys = true;
  const keyStore = new DatabaseKeyStore();
  let keys;

  if (requestedOrganizationId) {
    const access = await getOrganizationAccess(
      session.user.id,
      requestedOrganizationId,
    );
    if (!access) redirect('/keys');
    organization = {
      id: access.organization.id,
      name: access.organization.name,
      role: access.role,
    };
    canManageKeys = access.canManage;
    keys = await keyStore.listForOrganization(organization.id);
  } else {
    keys = await keyStore.listForOwner(session.user.id);
  }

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
          <Link href="/team">Teams</Link>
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
              {organization
                ? `Shared credentials for ${organization.name}. Team owners and admins can create or revoke keys.`
                : 'Personal credentials for your applications. Create a team to share keys with collaborators.'}
            </p>
          </div>
          <Link className="button button-secondary" href="/">
            Back to overview
          </Link>
        </div>
        <KeyManager
          keys={keys}
          organizations={organizations}
          organization={organization}
          canManageKeys={canManageKeys}
        />
      </main>
    </div>
  );
}
