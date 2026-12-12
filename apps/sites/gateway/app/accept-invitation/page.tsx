import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { organization } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { AcceptInvitationForm } from './accept-invitation-form';

export const metadata: Metadata = {
  title: 'Accept invitation — AI Gateway',
};

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ invitationId?: string | string[] }>;
}) {
  const query = await searchParams;
  const invitationId = Array.isArray(query.invitationId)
    ? query.invitationId[0]
    : query.invitationId;

  if (!invitationId || invitationId.length > 200) {
    return <InvitationUnavailable />;
  }

  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session?.user) {
    const next = `/accept-invitation?invitationId=${encodeURIComponent(invitationId)}`;
    redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  }

  let invitation: Awaited<ReturnType<typeof auth.api.getInvitation>> | null =
    null;
  try {
    invitation = await auth.api.getInvitation({
      query: { id: invitationId },
      headers: requestHeaders,
    });
  } catch {
    return <InvitationUnavailable />;
  }

  if (!invitation || invitation.status !== 'pending') {
    return <InvitationUnavailable />;
  }

  const [team] = await db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, invitation.organizationId))
    .limit(1);

  if (!team) return <InvitationUnavailable />;

  return (
    <main className="auth-page">
      <div className="accept-invitation-shell">
        <Link className="brand auth-brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>AI Gateway</span>
        </Link>
        <AcceptInvitationForm
          invitationId={invitationId}
          organizationName={team.name}
        />
      </div>
    </main>
  );
}

function InvitationUnavailable() {
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="invite-unavailable-title">
        <p className="eyebrow">Team invitation</p>
        <h1 id="invite-unavailable-title">Invitation unavailable</h1>
        <p className="auth-description">
          This invitation may have expired, been canceled, or been sent to
          another email address.
        </p>
        <Link className="button button-secondary" href="/team">
          Go to teams
        </Link>
      </section>
    </main>
  );
}
