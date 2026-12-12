'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await authClient.signOut();
      router.replace('/sign-in');
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      className="button button-secondary"
      disabled={pending}
      onClick={signOut}
      type="button"
    >
      {pending ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
