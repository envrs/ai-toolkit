import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { invitation, member, organization, user } from '@/lib/db/schema';

export interface OrganizationOption {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export interface OrganizationMemberView {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  createdAt: number;
}

export interface OrganizationInvitationView {
  id: string;
  email: string;
  role: string | null;
  expiresAt: number;
}

export interface OrganizationWorkspace {
  id: string;
  name: string;
  slug: string;
  role: string;
  canManage: boolean;
  members: OrganizationMemberView[];
  invitations: OrganizationInvitationView[];
}

export function canManageOrganization(role: string): boolean {
  return role
    .split(',')
    .map(value => value.trim())
    .some(value => value === 'owner' || value === 'admin');
}

export async function listUserOrganizations(
  userId: string,
): Promise<OrganizationOption[]> {
  return db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      role: member.role,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .orderBy(asc(organization.name));
}

export async function getOrganizationAccess(
  userId: string,
  organizationId: string,
): Promise<{
  organization: { id: string; name: string; slug: string };
  role: string;
  canManage: boolean;
} | null> {
  const [workspace] = await db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!workspace) return null;

  const [membership] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.organizationId, organizationId), eq(member.userId, userId)),
    )
    .limit(1);
  if (!membership) return null;

  return {
    organization: workspace,
    role: membership.role,
    canManage: canManageOrganization(membership.role),
  };
}

export async function getOrganizationWorkspace(
  userId: string,
  organizationId: string,
): Promise<OrganizationWorkspace | null> {
  const access = await getOrganizationAccess(userId, organizationId);
  if (!access) return null;

  const members = await db
    .select({
      id: member.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      role: member.role,
      createdAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt));

  const invitations = access.canManage
    ? await db
        .select({
          id: invitation.id,
          email: invitation.email,
          role: invitation.role,
          expiresAt: invitation.expiresAt,
        })
        .from(invitation)
        .where(
          and(
            eq(invitation.organizationId, organizationId),
            eq(invitation.status, 'pending'),
          ),
        )
        .orderBy(asc(invitation.createdAt))
    : [];

  return {
    ...access.organization,
    role: access.role,
    canManage: access.canManage,
    members: members.map(item => ({
      ...item,
      createdAt: item.createdAt.getTime(),
    })),
    invitations: invitations.map(item => ({
      ...item,
      expiresAt: item.expiresAt.getTime(),
    })),
  };
}
