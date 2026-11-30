const fs = require('fs');
const { extractReleaseNotes } = require('../../src/releaseNotes');

describe('Changelog Format Validation', () => {
  it('should match release notes extraction regex', () => {
    const changelog = fs.readFileSync('CHANGELOG.md', 'utf8');
    const version = '1.0.0';
    const notes = extractReleaseNotes(changelog, version);
    expect(notes).toContain('Initial release');
  });
});