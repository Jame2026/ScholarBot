import { describe, expect, it } from 'vitest';

import { buildCspHeader } from './csp';

function directive(policy: string, name: string): string | undefined {
  return policy
    .split('; ')
    .find((part) => part.startsWith(`${name} `))
    ?.slice(name.length + 1);
}

describe('buildCspHeader style-src', () => {
  it('keeps style elements nonce-gated in production', () => {
    const policy = buildCspHeader({ nonce: 'abc' });
    expect(directive(policy, 'style-src')).toBe("'self' 'nonce-abc'");
  });

  it('allows the dev overlay styles in development', () => {
    const policy = buildCspHeader({ nonce: 'abc', isDev: true });
    expect(directive(policy, 'style-src')).toBe("'self' 'unsafe-inline'");
    expect(directive(policy, 'script-src')).toContain("'nonce-abc'");
  });
});
