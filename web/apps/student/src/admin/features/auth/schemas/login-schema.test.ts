import { describe, expect, it } from 'vitest';

import { loginSchema } from './login-schema';

describe('loginSchema login', () => {
  it.each([
    '0882446786',
    '088 244 6786',
    '+855 88 244 6786',
    'owner@scholarbot.app',
    ' Owner@ScholarBot.app ',
  ])('accepts %s', (login) => {
    expect(loginSchema.safeParse({ login, password: 'x' }).success).toBe(true);
  });

  it.each(['admin', '12345', '0012345678', 'owner@', '@scholarbot.app'])('rejects %s', (login) => {
    expect(loginSchema.safeParse({ login, password: 'x' }).success).toBe(false);
  });
});
