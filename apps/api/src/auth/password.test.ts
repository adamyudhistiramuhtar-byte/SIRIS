import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('uses salted scrypt hashes and verifies only the matching password', async () => {
    const first = await hashPassword('strong test-only password');
    const second = await hashPassword('strong test-only password');
    expect(first).not.toBe(second);
    await expect(verifyPassword('strong test-only password', first)).resolves.toBe(true);
    await expect(verifyPassword('wrong password', first)).resolves.toBe(false);
  });

  it('fails closed for malformed or unsupported hashes', async () => {
    await expect(verifyPassword('anything', 'bcrypt$fake')).resolves.toBe(false);
  });
});
