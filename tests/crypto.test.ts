import { describe, expect, it } from 'vitest';
import { genCode, normalizeCode, open, seal, topicOf } from '../src/sync/crypto';

describe('pairing code + encryption', () => {
  it('code format', () => {
    for (let i = 0; i < 50; i++) expect(genCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(normalizeCode('7k4m 92mx ab2c')).toBe('7K4M-92MX-AB2C');
    expect(normalizeCode('7k4m-92mx-ab2')).toBeNull();
  });
  it('topic is 32 hex chars of sha256(code)', async () => {
    // sha256("ABCD-EFGH-JKLM")
    const t = await topicOf('ABCD-EFGH-JKLM');
    expect(t).toMatch(/^[0-9a-f]{32}$/);
    const { createHash } = await import('node:crypto');
    expect(t).toBe(createHash('sha256').update('ABCD-EFGH-JKLM').digest('hex').slice(0, 32));
  });
  it('seal/open round trip, wrong code fails quietly', async () => {
    const m = await seal('ABCD-EFGH-JKLM', { t: 'state', xp: 5, name: 'זולאר' });
    expect(m.startsWith('71.')).toBe(true);
    expect(await open('ABCD-EFGH-JKLM', m)).toEqual({ t: 'state', xp: 5, name: 'זולאר' });
    expect(await open('ABCD-EFGH-JKLN', m)).toBeNull();
    expect(await open('ABCD-EFGH-JKLM', 'garbage')).toBeNull();
  });
});
