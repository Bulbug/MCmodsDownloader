const { parseMrpack } = require('../../src/mrpackParser');

describe('MRPack Parser', () => {
  it('should parse valid MRPack index', () => {
    const validIndex = { files: [{ path: 'test.jar', hashes: { sha1: 'validhash' } }] };
    const result = parseMrpack(validIndex);
    expect(result.files[0].path).toBe('test.jar');
  });

  it('should throw for invalid MRPack format', () => {
    expect(() => parseMrpack(null)).toThrow('Invalid MRPack format');
  });
});