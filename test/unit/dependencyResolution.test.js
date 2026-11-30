import { describe, it, expect } from 'vitest';
import {
  findConflicts,
  hasConflict,
  getPerfMods,
  categorizeDependency,
  isValidLoader,
  getPluginLoader
} from '../../src/services/dependencyResolver.js';

describe('Dependency Resolution', () => {
  describe('findConflicts', () => {
    it('should find known conflicts', () => {
      const result = findConflicts(['starlight', 'scalablelux']);
      expect(result).toEqual([['starlight', 'scalablelux']]);
    });

    it('should return empty array for no conflicts', () => {
      const result = findConflicts(['sodium', 'lithium']);
      expect(result).toEqual([]);
    });

    it('should find multiple conflicts', () => {
      const result = findConflicts(['starlight', 'scalablelux', 'phosphor']);
      expect(result.length).toBe(3);
    });
  });

  describe('hasConflict', () => {
    it('should return true for known conflicts', () => {
      expect(hasConflict('starlight', 'scalablelux')).toBe(true);
    });

    it('should return false for non-conflicting mods', () => {
      expect(hasConflict('sodium', 'lithium')).toBe(false);
    });
  });

  describe('getPerfMods', () => {
    it('should return fabric performance mods', () => {
      const mods = getPerfMods('fabric');
      expect(mods).toContain('sodium');
      expect(mods).toContain('lithium');
    });

    it('should return forge performance mods', () => {
      const mods = getPerfMods('forge');
      expect(mods).toContain('embeddium');
    });

    it('should return empty array for unknown loader', () => {
      const mods = getPerfMods('unknown');
      expect(mods).toEqual([]);
    });
  });

  describe('categorizeDependency', () => {
    it('should categorize root dependencies', () => {
      expect(categorizeDependency({ root: true })).toBe('root');
    });

    it('should categorize required dependencies', () => {
      expect(categorizeDependency({})).toBe('required');
    });

    it('should categorize optional dependencies', () => {
      expect(categorizeDependency({ optIds: ['mod1'] })).toBe('optional');
    });

    it('should categorize incompatible dependencies', () => {
      expect(categorizeDependency({ incompat: ['mod1'] })).toBe('incompatible');
    });

    it('should categorize error dependencies', () => {
      expect(categorizeDependency({ error: 'some error' })).toBe('error');
    });
  });

  describe('isValidLoader', () => {
    it('should return true for valid fabric loader', () => {
      expect(isValidLoader('fabric', 'mod')).toBe(true);
    });

    it('should return true for valid forge loader', () => {
      expect(isValidLoader('forge', 'mod')).toBe(true);
    });

    it('should return false for invalid loader', () => {
      expect(isValidLoader('invalid', 'mod')).toBe(false);
    });
  });

  describe('getPluginLoader', () => {
    it('should return paper for unknown plugin loader', () => {
      expect(getPluginLoader('unknown')).toBe('paper');
    });
  });
});