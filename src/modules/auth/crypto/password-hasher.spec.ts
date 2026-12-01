import { PasswordHasher } from './password-hasher.js';

// Cheap cost so the suite stays fast; the production cost is the constructor default.
const hasher = new PasswordHasher({ N: 2 ** 10, r: 8, p: 1 });

describe('PasswordHasher', () => {
  it('verifies the right password and rejects a wrong one', async () => {
    const stored = await hasher.hash('correct horse 1');
    expect(stored).toMatch(/^scrypt\$1024\$8\$1\$/);
    await expect(hasher.verify('correct horse 1', stored)).resolves.toBe(true);
    await expect(hasher.verify('correct horse 2', stored)).resolves.toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hasher.hash('same password 1')).not.toBe(
      await hasher.hash('same password 1'),
    );
  });

  it('returns false (after doing the work) when there is no stored hash', async () => {
    await expect(hasher.verify('anything 1', null)).resolves.toBe(false);
    await expect(hasher.verify('anything 1', undefined)).resolves.toBe(false);
  });

  it('rejects malformed hashes and empty passwords', async () => {
    await expect(hasher.verify('x', 'not-a-hash')).resolves.toBe(false);
    await expect(hasher.hash('')).rejects.toThrow(RangeError);
  });

  it('asks for a rehash when the cost changes', async () => {
    const stored = await hasher.hash('password 1');
    expect(hasher.needsRehash(stored)).toBe(false);
    expect(
      new PasswordHasher({ N: 2 ** 11, r: 8, p: 1 }).needsRehash(stored),
    ).toBe(true);
  });
});
