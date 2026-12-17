// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { sha256Hash64 } from './sha256';

describe('sha256Hash64', () => {
  it('輸出符合 NIST FIPS 180-4 標準測試向量的前 64 bits', () => {
    // 來源：NIST FIPS 180-4 / CSRC SHA-256 test vectors
    // "" -> e3b0c442 98fc1c14 ...
    expect(sha256Hash64('')).toEqual([0xe3b0c442, 0x98fc1c14]);
    // "abc" -> ba7816bf 8f01cfea ...
    expect(sha256Hash64('abc')).toEqual([0xba7816bf, 0x8f01cfea]);
    // 超過單一 64-byte block 的輸入（56 bytes）-> 248d6a61 d20638b8 ...
    expect(sha256Hash64('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toEqual([0x248d6a61, 0xd20638b8]);
  });
});
