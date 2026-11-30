const { applyOverrides } = require('../../src/overrideHandler');

describe('Override Preservation', () => {
  it('should preserve valid overrides', () => {
    const result = applyOverrides({ base: 'value' }, { base: 'override' });
    expect(result.base).toBe('override');
  });

  it('should ignore invalid overrides', () => {
    const result = applyOverrides({ base: 'value' }, { invalid: 'override' });
    expect(result.base).toBe('value');
  });
});