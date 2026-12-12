'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CopyButton } from '@/app/copy-button';
import { authClient } from '@/lib/auth-client';
import type { OrganizationOption, OrganizationWorkspace } from '@/lib/teams';

function createSlug(name: string) {
  const base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 44);
  return `${base || 'team'}-${crypto.randomUUID().slice(0, 8)}`;
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function InvitationLinkButton({ invitationId }: { invitationId: string }) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    const link = new URL('/accept-invitation', window.location.origin);
    link.searchParams.set('invitationId', invitationId);
    try {
      await navigator.clipboard.writeText(link.toString());
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button className="copy-button" onClick={copyLink} type="button">
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

export function TeamManager({
  organizations,
  workspace,
  currentUserId,
}: {
  organizations: OrganizationOption[];
  workspace: OrganizationWorkspace | null;
  currentUserId: string;
}) {
  const router = useRouter();
  const [teamName, setTeamName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [inviteFor, setInviteFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function createTeam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = teamName.trim();
    if (name.length < 2 || name.length > 64) {
      setError('Team names must be between 2 and 64 characters.');
      return;
    }

    setError(null);
    setNotice(null);
    setPending(true);
    try {
      const result = await authClient.organization.create({
        name,
        slug: createSlug(name),
      });
      if (result.error || !result.data) {
        setError('We could not create this team. Please try again.');
        return;
      }
      setTeamName('');
      router.push(`/team?organizationId=${encodeURIComponent(result.data.id)}`);
      router.refresh();
    } catch {
      setError('We could not create this team. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function inviteMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspace?.canManage) return;
    const email = inviteEmail.trim().toLowerCase();
    if (email.length > 254) {
      setError('Enter a valid email address.');
      return;
    }

    setError(null);
    setNotice(null);
    setInviteLink(null);
    setPending(true);
    try {
      const result = await authClient.organization.inviteMember({
        email,
        role: inviteRole,
        organizationId: workspace.id,
      });
      if (result.error || !result.data?.id) {
        setError(
          'We could not invite that address. Check pending invitations and try again.',
        );
        return;
      }
      const link = new URL('/accept-invitation', window.location.origin);
      link.searchParams.set('invitationId', result.data.id);
      setInviteEmail('');
      setInviteFor(email);
      setInviteLink(link.toString());
      setNotice(
        'Invitation created. Send this private link directly to the invited person.',
      );
      router.refresh();
    } catch {
      setError(
        'We could not invite that address. Check pending invitations and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  async function cancelInvitation(invitationId: string) {
    if (!workspace?.canManage) return;
    if (!window.confirm('Cancel this pending invitation?')) return;

    setError(null);
    setPending(true);
    try {
      const result = await authClient.organization.cancelInvitation({
        invitationId,
      });
      if (result.error) {
        setError('We could not cancel that invitation. Please try again.');
        return;
      }
      setNotice('Invitation cancelled.');
      router.refresh();
    } catch {
      setError('We could not cancel that invitation. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function removeMember(memberId: string, email: string) {
    if (!workspace?.canManage) return;
    if (!window.confirm(`Remove ${email} from ${workspace.name}?`)) return;

    setError(null);
    setPending(true);
    try {
      const result = await authClient.organization.removeMember({
        memberIdOrEmail: memberId,
        organizationId: workspace.id,
      });
      if (result.error) {
        setError('We could not remove that member. Please try again.');
        return;
      }
      setNotice('Member removed from the team.');
      router.refresh();
    } catch {
      setError('We could not remove that member. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="team-manager">
      <section
        className="team-switcher-panel"
        aria-label="Team workspace selector"
      >
        <label className="form-field" htmlFor="team-workspace">
          <span>Shared workspace</span>
          <select
            id="team-workspace"
            value={workspace?.id ?? ''}
            onChange={event => {
              const organizationId = event.target.value;
              router.push(
                organizationId
                  ? `/team?organizationId=${encodeURIComponent(organizationId)}`
                  : '/team',
              );
            }}
          >
            <option value="">Choose a team</option>
            {organizations.map(item => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <Link className="button button-secondary" href="/keys">
          Personal API keys <span aria-hidden="true">→</span>
        </Link>
      </section>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {!workspace && organizations.length > 0 && (
        <section className="team-list-panel" aria-labelledby="team-list-title">
          <div className="team-panel-heading">
            <div>
              <p className="eyebrow">Your shared workspaces</p>
              <h2 id="team-list-title">Choose a team</h2>
            </div>
            <span className="key-count">
              {organizations.length}{' '}
              {organizations.length === 1 ? 'team' : 'teams'}
            </span>
          </div>
          <div className="team-list">
            {organizations.map(item => (
              <Link
                className="team-list-row"
                href={`/team?organizationId=${encodeURIComponent(item.id)}`}
                key={item.id}
              >
                <span>
                  <strong>{item.name}</strong>
                  <code>{item.slug}</code>
                </span>
                <span className="team-role">{item.role}</span>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {workspace && (
        <section
          className="team-members-panel"
          aria-labelledby="team-members-title"
        >
          <div className="team-panel-heading">
            <div>
              <p className="eyebrow">Shared workspace</p>
              <h2 id="team-members-title">{workspace.name}</h2>
              <p className="team-slug">
                {workspace.slug} · your role: {workspace.role}
              </p>
            </div>
            <Link
              className="button button-secondary"
              href={`/keys?organizationId=${encodeURIComponent(workspace.id)}`}
            >
              Shared API keys <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="team-members-list">
            <div className="team-subheading">
              <h3>Members</h3>
              <span className="key-count">{workspace.members.length}</span>
            </div>
            {workspace.members.map(member => (
              <div className="team-member-row" key={member.id}>
                <span className="team-avatar" aria-hidden="true">
                  {member.name.trim().slice(0, 1).toUpperCase() ||
                    member.email.slice(0, 1).toUpperCase()}
                </span>
                <span className="team-member-identity">
                  <strong>{member.name}</strong>
                  <span>{member.email}</span>
                </span>
                <span className="team-role">{member.role}</span>
                {workspace.canManage &&
                  member.userId !== currentUserId &&
                  member.role !== 'owner' && (
                    <button
                      className="revoke-button"
                      disabled={pending}
                      onClick={() => removeMember(member.id, member.email)}
                      type="button"
                    >
                      Remove
                    </button>
                  )}
              </div>
            ))}
          </div>

          {workspace.canManage ? (
            <div className="team-invitation-area">
              <div className="team-subheading">
                <div>
                  <h3>Invite a teammate</h3>
                  <p>
                    Invite links expire after 48 hours and only work for the
                    invited email.
                  </p>
                </div>
              </div>
              <form className="team-invite-form" onSubmit={inviteMember}>
                <label className="form-field">
                  <span>Email address</span>
                  <input
                    autoComplete="email"
                    maxLength={254}
                    onChange={event => setInviteEmail(event.target.value)}
                    placeholder="teammate@company.com"
                    required
                    type="email"
                    value={inviteEmail}
                  />
                </label>
                <label className="form-field">
                  <span>Role</span>
                  <select
                    onChange={event =>
                      setInviteRole(event.target.value as 'member' | 'admin')
                    }
                    value={inviteRole}
                  >
                    <option value="member">Member — view shared keys</option>
                    <option value="admin">
                      Admin — manage members and keys
                    </option>
                  </select>
                </label>
                <button
                  className="button button-primary"
                  disabled={pending}
                  type="submit"
                >
                  {pending ? 'Creating invite…' : 'Create invite link'}
                </button>
              </form>
              {notice && (
                <p className="team-notice" role="status">
                  {notice}
                </p>
              )}
              {inviteLink && (
                <div className="team-invite-link">
                  <span>{inviteFor}</span>
                  <code>{inviteLink}</code>
                  <CopyButton value={inviteLink} label="Copy invite link" />
                </div>
              )}
              {workspace.invitations.length > 0 && (
                <div className="pending-invitations">
                  <div className="team-subheading">
                    <h3>Pending invitations</h3>
                  </div>
                  {workspace.invitations.map(invitation => (
                    <div className="team-invitation-row" key={invitation.id}>
                      <span className="team-member-identity">
                        <strong>{invitation.email}</strong>
                        <span>
                          {invitation.role ?? 'member'} · expires{' '}
                          {formatDate(invitation.expiresAt)}
                        </span>
                      </span>
                      <InvitationLinkButton invitationId={invitation.id} />
                      <button
                        className="revoke-button"
                        disabled={pending}
                        onClick={() => cancelInvitation(invitation.id)}
                        type="button"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="team-read-only-note">
              Team members can view shared key metadata. Only owners and admins
              can invite members or manage keys.
            </p>
          )}
        </section>
      )}

      <section
        className="team-create-panel"
        aria-labelledby="create-team-title"
      >
        <div>
          <p className="eyebrow">New shared workspace</p>
          <h2 id="create-team-title">Create a team</h2>
          <p>
            Team API keys and membership are shared with collaborators you
            invite.
          </p>
        </div>
        <form className="team-create-form" onSubmit={createTeam}>
          <label className="form-field">
            <span>Team name</span>
            <input
              autoComplete="organization"
              maxLength={64}
              onChange={event => setTeamName(event.target.value)}
              placeholder="e.g. Product team"
              required
              value={teamName}
            />
          </label>
          <button
            className="button button-primary"
            disabled={pending}
            type="submit"
          >
            {pending ? 'Creating team…' : 'Create team'}
          </button>
        </form>
      </section>
    </div>
  );
}
