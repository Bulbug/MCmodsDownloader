const { resolveDependencies } = require('../../src/dependencyResolver');

describe('Dependency Resolution', () => {
  it('should resolve valid dependencies', async () => {
    const result = await resolveDependencies(['valid-dep']);
    expect(result).toContain('valid-dep@1.0.0');
  });

  it('should fail for invalid dependencies', async () => {
    await expect(resolveDependencies(['invalid-dep'])).rejects.toThrow();
  });
});