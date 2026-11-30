const { validatePath } = require('../../src/pathValidator');

describe('Path Validation', () => {
  it('should validate safe paths', () => {
    expect(validatePath('/safe/path')).toBe(true);
  });

  it('should reject unsafe paths', () => {
    expect(validatePath('../unsafe')).toBe(false);
  });
});