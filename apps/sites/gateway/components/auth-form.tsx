'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export function AuthForm({
  mode,
  redirectTo = '/keys',
}: {
  mode: 'sign-in' | 'sign-up';
  redirectTo?: string;
}) {
  const router = useRouter();
  const isSignUp = mode === 'sign-up';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name: name.trim(), email, password })
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(
          'Unable to authenticate with those details. Please try again.',
        );
        setPending(false);
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch {
      setError('Unable to authenticate right now. Please try again.');
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="brand auth-brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>AI Gateway</span>
        </Link>
        <p className="eyebrow">Workspace access</p>
        <h1 id="auth-title">
          {isSignUp ? 'Create your account' : 'Welcome back'}
        </h1>
        <p className="auth-description">
          {isSignUp
            ? 'Sign up to create and manage your API keys.'
            : 'Sign in to manage your API keys.'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <label className="form-field">
              <span>Name</span>
              <input
                autoComplete="name"
                name="name"
                onChange={event => setName(event.target.value)}
                required
                value={name}
              />
            </label>
          )}
          <label className="form-field">
            <span>Email</span>
            <input
              autoComplete="email"
              name="email"
              onChange={event => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="form-field">
            <span>Password</span>
            <input
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              minLength={8}
              name="password"
              onChange={event => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="button button-primary auth-submit"
            disabled={pending}
            type="submit"
          >
            {pending ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-switch">
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <Link
            href={`${isSignUp ? '/sign-in' : '/sign-up'}?next=${encodeURIComponent(redirectTo)}`}
          >
            {isSignUp ? 'Sign in' : 'Create one'}
          </Link>
        </p>
      </section>
    </main>
  );
}
