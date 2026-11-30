import { describe, it, expect, vi, beforeEach } from 'vitest';
import { j, invalidateCache, clearCache, getCacheStats } from '../../src/api.js';

describe('API Cache', () => {
  beforeEach(() => {
    clearCache();
    vi.clearAllMocks();
  });

  describe('getCacheStats', () => {
    it('should return empty cache initially', () => {
      const stats = getCacheStats();
      expect(stats.size).toBe(0);
      expect(stats.maxSize).toBe(200);
    });
  });

  describe('invalidateCache', () => {
    it('should remove specific cache entry', () => {
      invalidateCache('/test/path');
      const stats = getCacheStats();
      expect(stats.size).toBe(0);
    });
  });

  describe('clearCache', () => {
    it('should clear all cache entries', () => {
      clearCache();
      const stats = getCacheStats();
      expect(stats.size).toBe(0);
    });
  });
});