'use server';

import { createApiKey } from '@ai-toolkit/security-auth';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { DatabaseKeyStore } from '@/lib/keys';

export type CreateKeyState = {
  error?: string;
  createdKey?: { id: string; label: string; secret: string };
};

export async function createApiKeyAction(
  _previousState: CreateKeyState,
  formData: FormData,
): Promise<CreateKeyState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user)
    return { error: 'Your session expired. Sign in and try again.' };

  const labelValue = formData.get('label');
  const budgetValue = formData.get('budgetCap');
  const expiryValue = formData.get('expiresDays');
  if (typeof labelValue !== 'string') return { error: 'Enter a key name.' };

  const label = labelValue.trim();
  if (label.length < 1 || label.length > 64) {
    return { error: 'Key names must be between 1 and 64 characters.' };
  }

  let budgetCap: number | undefined;
  if (typeof budgetValue === 'string' && budgetValue.trim()) {
    budgetCap = Number(budgetValue);
    if (
      !Number.isFinite(budgetCap) ||
      budgetCap <= 0 ||
      budgetCap > 1_000_000
    ) {
      return { error: 'Set a spend limit between 0 and 1,000,000.' };
    }
  }

  let expiresAt: number | undefined;
  if (typeof expiryValue === 'string' && expiryValue.trim()) {
    const expiresDays = Number(expiryValue);
    if (
      !Number.isInteger(expiresDays) ||
      expiresDays < 1 ||
      expiresDays > 3650
    ) {
      return { error: 'Choose an expiry between 1 and 3,650 days.' };
    }
    expiresAt = Date.now() + expiresDays * 24 * 60 * 60 * 1000;
  }

  const ownerId = session.user.id;
  const { record, secret } = createApiKey({
    tenantId: ownerId,
    scopes: ['gateway:chat'],
    budgetCap,
    expiresAt,
  });

  try {
    await new DatabaseKeyStore().save(record, ownerId, label);
  } catch {
    return { error: 'We could not create this key. Please try again.' };
  }

  revalidatePath('/keys');
  return { createdKey: { id: record.id, label, secret } };
}

export async function revokeApiKeyAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user)
    return { ok: false, error: 'Your session expired. Sign in again.' };
  if (!/^[a-f0-9]{16}$/.test(id)) {
    return { ok: false, error: 'That key could not be found.' };
  }

  try {
    const revoked = await new DatabaseKeyStore().revokeForOwner(
      session.user.id,
      id,
    );
    if (!revoked)
      return {
        ok: false,
        error: 'That key is already revoked or unavailable.',
      };
    revalidatePath('/keys');
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'We could not revoke this key. Please try again.',
    };
  }
}
