'use server';

import { createApiKey } from '@ai-toolkit/security-auth';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { getOrganizationAccess } from '@/lib/teams';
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
  const organizationValue = formData.get('organizationId');
  if (organizationValue !== null && typeof organizationValue !== 'string') {
    return { error: 'The selected workspace is unavailable.' };
  }
  const organizationId = organizationValue?.trim() || undefined;
  if (organizationId && organizationId.length > 128) {
    return { error: 'The selected workspace is unavailable.' };
  }
  if (organizationId) {
    const organizationAccess = await getOrganizationAccess(
      ownerId,
      organizationId,
    );
    if (!organizationAccess?.canManage) {
      return {
        error: 'Only workspace owners and admins can create team keys.',
      };
    }
  }

  const { record, secret } = createApiKey({
    tenantId: organizationId ?? ownerId,
    scopes: ['gateway:chat'],
    budgetCap,
    expiresAt,
  });

  try {
    await new DatabaseKeyStore().save(record, ownerId, label, organizationId);
  } catch {
    return { error: 'We could not create this key. Please try again.' };
  }

  revalidatePath('/keys');
  return { createdKey: { id: record.id, label, secret } };
}

export async function revokeApiKeyAction(
  id: string,
  organizationId?: string,
): Promise<{ ok: boolean; error?: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user)
    return { ok: false, error: 'Your session expired. Sign in again.' };
  if (!/^[a-f0-9]{16}$/.test(id)) {
    return { ok: false, error: 'That key could not be found.' };
  }
  if (
    organizationId !== undefined &&
    (typeof organizationId !== 'string' || organizationId.length > 128)
  ) {
    return { ok: false, error: 'That workspace is unavailable.' };
  }

  try {
    const store = new DatabaseKeyStore();
    let revoked: boolean;
    if (organizationId) {
      const access = await getOrganizationAccess(
        session.user.id,
        organizationId,
      );
      if (!access?.canManage) {
        return {
          ok: false,
          error: 'Only workspace owners and admins can revoke team keys.',
        };
      }
      revoked = await store.revokeForOrganization(organizationId, id);
    } else {
      revoked = await store.revokeForOwner(session.user.id, id);
    }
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
