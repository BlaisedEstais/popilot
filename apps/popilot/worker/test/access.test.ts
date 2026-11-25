import { describe, expect, it } from 'vitest';
import {
  accessCookie,
  codeHash,
  isValidCode,
  normalizeCode,
  signAccess,
  verifyAccess,
} from '../src/access.ts';

describe('code d’accès', () => {
  it('lit un code comme il est tapé : casse, accents, espaces', async () => {
    expect(normalizeCode('  Phare Éclusé 4821 ')).toBe('phare-ecluse-4821');
    expect(normalizeCode('phare-ECLUSE-4821')).toBe('phare-ecluse-4821');
    const hash = await codeHash('phare-ecluse-4821');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await isValidCode('Phare éclusé 4821', `${'0'.repeat(64)},${hash}`)).toBe(true);
    expect(await isValidCode('phare-ecluse-4822', hash)).toBe(false);
    expect(await isValidCode('', hash)).toBe(false);
    expect(await isValidCode('phare-ecluse-4821', undefined)).toBe(false);
  });

  it('signe un cookie qui expire, et refuse un cookie forgé ou d’une autre clé', async () => {
    const now = Date.UTC(2026, 10, 23, 20, 0);
    const value = await signAccess('clé', now + 60_000);
    expect(await verifyAccess('clé', value, now)).toBe(now + 60_000);
    expect(await verifyAccess('clé', value, now + 60_001)).toBeNull();
    expect(await verifyAccess('autre clé', value, now)).toBeNull();
    const later = value.replace(/^v1\.\d+/, `v1.${now + 600_000}`);
    expect(await verifyAccess('clé', later, now)).toBeNull();
    expect(await verifyAccess(undefined, value, now)).toBeNull();
    expect(accessCookie(value, now + 60_000, now)).toMatch(
      /^popilot_access=v1\.\d+\.[0-9a-f]{64}; Path=\/popilot\/; Max-Age=60; HttpOnly; Secure; SameSite=Strict$/,
    );
    expect(accessCookie(null, null, now)).toMatch(/Max-Age=0/);
  });
});
