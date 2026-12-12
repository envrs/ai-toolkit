'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export function AcceptInvitationForm({
  invitationId,
  organizationName,
}: {
  invitationId: string;
  organizationName: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function acceptInvitation() {
    setPending(true);
    setError(null);
    try {
      const result = await authClient.organization.acceptInvitation({
        invitationId,
      });
      if (result.error) {
        setError(
          'This invitation could not be accepted. Check that you are signed in with the invited email.',
        );
        setPending(false);
        return;
      }
      router.replace('/team');
      router.refresh();
    } catch {
      setError('This invitation could not be accepted. Please try again.');
      setPending(false);
    }
  }

  return (
    <section
      className="auth-card accept-invitation-card"
      aria-labelledby="invite-title"
    >
      <p className="eyebrow">Team invitation</p>
      <h1 id="invite-title">Join {organizationName}</h1>
      <p className="auth-description">
        You have been invited to share this workspace and its API-key metadata.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button button-primary auth-submit"
        disabled={pending}
        onClick={acceptInvitation}
        type="button"
      >
        {pending ? 'Accepting invitation…' : 'Accept invitation'}
      </button>
    </section>
  );
}
