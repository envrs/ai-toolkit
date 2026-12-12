export function safeInternalPath(value: string | undefined): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  ) {
    return '/keys';
  }

  try {
    const target = new URL(value, 'https://gateway.invalid');
    if (target.origin !== 'https://gateway.invalid') return '/keys';
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return '/keys';
  }
}
