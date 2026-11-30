const { validateCache } = require('../../src/apiCache');

describe('API Cache Validation', () => {
  it('should validate a valid cache entry', () => {
    const validEntry = { timestamp: Date.now(), data: 'test' };
    expect(validateCache(validEntry)).toBe(true);
  });

  it('should invalidate an expired cache entry', () => {
    const expiredEntry = { timestamp: Date.now() - 1000 * 60 * 60 * 24, data: 'test' };
    expect(validateCache(expiredEntry)).toBe(false);
  });
});