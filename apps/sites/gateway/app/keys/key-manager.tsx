'use client';

import { useActionState, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createApiKeyAction,
  revokeApiKeyAction,
  type CreateKeyState,
} from '@/app/actions/keys';
import type { ManagedApiKey } from '@/lib/keys';
import type { OrganizationOption } from '@/lib/teams';

const initialState: CreateKeyState = {};

function formatDate(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function formatBudget(amount: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function KeyManager({
  keys,
  organizations,
  organization,
  canManageKeys,
}: {
  keys: ManagedApiKey[];
  organizations: OrganizationOption[];
  organization: { id: string; name: string; role: string } | null;
  canManageKeys: boolean;
}) {
  const router = useRouter();
  const [state, formAction, creating] = useActionState(
    createApiKeyAction,
    initialState,
  );
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  );
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  function revokeKey(key: ManagedApiKey) {
    if (
      !window.confirm(
        `Revoke “${key.label}”? Requests using this key will stop working.`,
      )
    ) {
      return;
    }

    setRevokeError(null);
    setRevokingId(key.id);
    startTransition(async () => {
      const result = await revokeApiKeyAction(key.id, organization?.id);
      setRevokingId(null);
      if (!result.ok) {
        setRevokeError(result.error ?? 'Unable to revoke this key.');
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="keys-page-content">
      <section className="key-workspace-switcher" aria-label="Key workspace">
        <label className="form-field" htmlFor="key-workspace">
          <span>Workspace</span>
          <select
            id="key-workspace"
            value={organization?.id ?? ''}
            onChange={event => {
              const organizationId = event.target.value;
              router.push(
                organizationId
                  ? `/keys?organizationId=${encodeURIComponent(organizationId)}`
                  : '/keys',
              );
            }}
          >
            <option value="">Personal</option>
            {organizations.map(item => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <Link
          className="text-link"
          href={
            organization
              ? `/team?organizationId=${encodeURIComponent(organization.id)}`
              : '/team'
          }
        >
          Manage team access <span aria-hidden="true">→</span>
        </Link>
      </section>
      <div className="keys-content">
        {canManageKeys ? (
          <section
            className="key-create-panel"
            aria-labelledby="create-key-title"
          >
            <div className="key-panel-heading">
              <div>
                <p className="eyebrow">New credential</p>
                <h2 id="create-key-title">Create an API key</h2>
                <p>
                  Give each application or environment its own key so you can
                  revoke it independently.
                </p>
              </div>
              <span className="scope-badge">gateway:chat</span>
            </div>

            <form action={formAction} className="key-create-form">
              {organization && (
                <input
                  name="organizationId"
                  type="hidden"
                  value={organization.id}
                />
              )}
              <label className="form-field">
                <span>Key name</span>
                <input
                  autoComplete="off"
                  maxLength={64}
                  name="label"
                  placeholder="e.g. Production app"
                  required
                />
              </label>
              <div className="key-options-row">
                <label className="form-field">
                  <span>
                    Monthly spend limit{' '}
                    <span className="field-note">(optional, USD)</span>
                  </span>
                  <input
                    inputMode="decimal"
                    max="1000000"
                    min="0.01"
                    name="budgetCap"
                    placeholder="No limit"
                    step="0.01"
                    type="number"
                  />
                </label>
                <label className="form-field">
                  <span>Expires after</span>
                  <select defaultValue="" name="expiresDays">
                    <option value="">Never</option>
                    <option value="30">30 days</option>
                    <option value="90">90 days</option>
                    <option value="365">1 year</option>
                  </select>
                </label>
              </div>
              {state.error && (
                <p className="form-error" role="alert">
                  {state.error}
                </p>
              )}
              <button
                className="button button-primary create-key-button"
                disabled={creating}
                type="submit"
              >
                {creating ? 'Creating key…' : 'Create key'}
              </button>
            </form>

            {state.createdKey && (
              <div className="new-key-secret" role="status" aria-live="polite">
                <div>
                  <strong>{state.createdKey.label} is ready</strong>
                  <p>Copy this secret now. It will not be shown again.</p>
                </div>
                <div className="secret-copy-row">
                  <code>{state.createdKey.secret}</code>
                  <button
                    className="copy-button"
                    onClick={() => copySecret(state.createdKey!.secret)}
                    type="button"
                  >
                    {copyState === 'copied'
                      ? 'Copied'
                      : copyState === 'failed'
                        ? 'Copy failed'
                        : 'Copy key'}
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <section className="key-create-panel key-read-only">
            <p className="eyebrow">Team credentials</p>
            <h2>Shared keys for {organization?.name}</h2>
            <p>
              You can view key metadata as a team member. Workspace owners and
              admins manage creation and revocation.
            </p>
          </section>
        )}

        <section className="key-list-panel" aria-labelledby="key-list-title">
          <div className="key-list-heading">
            <div>
              <p className="eyebrow">Credentials</p>
              <h2 id="key-list-title">
                {organization
                  ? `${organization.name} API keys`
                  : 'Your API keys'}
              </h2>
            </div>
            <span className="key-count">
              {keys.length} {keys.length === 1 ? 'key' : 'keys'}
            </span>
          </div>
          <p className="key-list-note">
            Secrets are only displayed once, immediately after creation. Stored
            values are salted hashes.
          </p>
          {revokeError && (
            <p className="form-error" role="alert">
              {revokeError}
            </p>
          )}
          {keys.length === 0 ? (
            <div className="keys-empty-state">
              <strong>No keys yet</strong>
              <p>
                Create a key for an app or environment to start sending
                requests.
              </p>
            </div>
          ) : (
            <div className="key-table-wrap">
              <table className="key-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Created</th>
                    <th scope="col">Budget</th>
                    <th scope="col">Expires</th>
                    <th scope="col">Status</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map(key => {
                    const expired =
                      key.expiresAt !== null && key.expiresAt <= Date.now();
                    const status = key.revoked
                      ? 'Revoked'
                      : expired
                        ? 'Expired'
                        : 'Active';
                    return (
                      <tr key={key.id}>
                        <td>
                          <div className="key-name-cell">
                            <strong>{key.label}</strong>
                            <code>ak_{key.id}_••••••••</code>
                          </div>
                        </td>
                        <td>{formatDate(key.createdAt)}</td>
                        <td>
                          {key.budgetCap === null
                            ? 'No limit'
                            : formatBudget(key.budgetCap)}
                        </td>
                        <td>
                          {key.expiresAt === null
                            ? 'Never'
                            : formatDate(key.expiresAt)}
                        </td>
                        <td>
                          <span
                            className={`key-status ${status.toLowerCase()}`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="key-actions-cell">
                          {!key.revoked && canManageKeys && (
                            <button
                              className="revoke-button"
                              disabled={isPending && revokingId === key.id}
                              onClick={() => revokeKey(key)}
                              type="button"
                            >
                              {isPending && revokingId === key.id
                                ? 'Revoking…'
                                : 'Revoke'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
