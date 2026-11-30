const { verifyHash } = require('../../src/hashVerifier');
const crypto = require('crypto');

describe('Hash Verification', () => {
  it('should validate correct SHA1 hash', () => {
    const data = 'test-data';
    const hash = crypto.createHash('sha1').update(data).digest('hex');
    expect(verifyHash(data, hash)).toBe(true);
  });

  it('should invalidate incorrect hash', () => {
    expect(verifyHash('test-data', 'wronghash')).toBe(false);
  });
});