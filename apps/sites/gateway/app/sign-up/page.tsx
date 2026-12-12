import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth-form';
import { auth } from '@/lib/auth';
import { safeInternalPath } from '@/lib/safe-path';

export const metadata: Metadata = {
  title: 'Create an account — AI Gateway',
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const redirectTo = safeInternalPath(next);
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user) redirect(redirectTo);
  return <AuthForm mode="sign-up" redirectTo={redirectTo} />;
}
