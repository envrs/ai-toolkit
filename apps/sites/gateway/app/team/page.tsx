import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignOutButton } from '@/components/sign-out-button';
import { auth } from '@/lib/auth';
import { getOrganizationWorkspace, listUserOrganizations } from '@/lib/teams';
import { TeamManager } from './team-manager';

export const metadata: Metadata = {
  title: 'Teams — AI Gateway',
  description: 'Manage shared AI Gateway workspaces and members.',
};

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string | string[] }>;
}) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session?.user) redirect('/sign-in?next=%2Fteam');

  const query = await searchParams;
  const requestedOrganizationId = Array.isArray(query.organizationId)
    ? query.organizationId[0]
    : query.organizationId;
  const organizations = await listUserOrganizations(session.user.id);
  const workspace = requestedOrganizationId
    ? await getOrganizationWorkspace(session.user.id, requestedOrganizationId)
    : null;

  if (requestedOrganizationId && !workspace) redirect('/team');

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
          <Link href="/keys">API keys</Link>
          <Link href="/team" aria-current="page">
            Teams
          </Link>
        </nav>
        <div className="account-actions">
          <span className="account-email">{session.user.email}</span>
          <SignOutButton />
        </div>
      </header>

      <main className="dashboard keys-dashboard team-dashboard">
        <div className="page-heading keys-page-heading">
          <div>
            <p className="eyebrow">Workspace settings</p>
            <h1>Teams and members</h1>
            <p className="page-lede">
              Create shared workspaces, invite collaborators, and manage API-key
              access.
            </p>
          </div>
          <Link className="button button-secondary" href="/keys">
            API keys <span aria-hidden="true">→</span>
          </Link>
        </div>
        <TeamManager
          organizations={organizations}
          workspace={workspace}
          currentUserId={session.user.id}
        />
      </main>
    </div>
  );
}
