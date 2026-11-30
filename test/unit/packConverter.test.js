import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  validateStandardMrpack,
  extractOverrides,
  preserveVersions,
  convertMrpack,
  PackFormat
} from '../../src/services/packConverter.js';
import JSZip from 'jszip';

describe('Pack Converter', () => {
  let mockZip;

  beforeEach(() => {
    mockZip = {
      file: vi.fn(),
      loadAsync: vi.fn()
    };
    vi.mock('jszip', () => ({
      default: { loadAsync: vi.fn() }
    }));
  });

  describe('validateStandardMrpack', () => {
    it('should throw if modrinth.index.json is missing', async () => {
      const zip = {
        file: vi.fn().mockReturnValue(null),
        loadAsync: vi.fn().mockResolvedValue({})
      };
      const JSZip = (await import('jszip')).default;
      JSZip.loadAsync.mockResolvedValue(zip);

      const blob = new Blob();
      await expect(validateStandardMrpack(blob)).rejects.toThrow('modrinth.index.json is missing');
    });

    it('should throw if files field is missing', async () => {
      const zip = {
        file: vi.fn().mockReturnValue({
          async: vi.fn().mockResolvedValue(JSON.stringify({}))
        }),
        loadAsync: vi.fn().mockResolvedValue({})
      };
      const JSZip = (await import('jszip')).default;
      JSZip.loadAsync.mockResolvedValue(zip);

      const blob = new Blob();
      await expect(validateStandardMrpack(blob)).rejects.toThrow('files field is missing or not an array');
    });

    it('should validate correct .mrpack structure', async () => {
      const index = {
        formatVersion: 1,
        files: [
          { path: 'mods/test.jar', hashes: { sha1: 'abc123', sha512: 'def456' } }
        ],
        dependencies: { minecraft: '1.20.1' }
      };
      const zip = {
        file: vi.fn().mockReturnValue({
          async: vi.fn().mockResolvedValue(JSON.stringify(index))
        }),
        loadAsync: vi.fn().mockResolvedValue({})
      };
      const JSZip = (await import('jszip')).default;
      JSZip.loadAsync.mockResolvedValue(zip);

      const blob = new Blob();
      const result = await validateStandardMrpack(blob);
      expect(result.format).toBe(PackFormat.STANDARD);
      expect(result.files).toHaveLength(1);
    });
  });

  describe('extractOverrides', () => {
    it('should extract override files', () => {
      const index = {
        overrides: {
          'config/test.txt': { file: 'overrides/config/test.txt' }
        }
      };
      const zip = {
        file: vi.fn().mockReturnValue({
          async: vi.fn().mockResolvedValue('test content')
        })
      };

      const result = extractOverrides(index, zip);
      expect(result).toHaveProperty('config/test.txt');
      expect(result['config/test.txt'].content).resolves.toBe('test content');
    });

    it('should return empty object for no overrides', () => {
      const index = { overrides: {} };
      const zip = { file: vi.fn() };

      const result = extractOverrides(index, zip);
      expect(result).toEqual({});
    });
  });

  describe('preserveVersions', () => {
    it('should extract minecraft version', () => {
      const index = { dependencies: { minecraft: '1.20.1' } };
      const result = preserveVersions(index);
      expect(result.minecraft).toBe('1.20.1');
    });

    it('should extract fabric loader version', () => {
      const index = { dependencies: { 'fabric-loader': '0.14.0' } };
      const result = preserveVersions(index);
      expect(result.loader).toBe('0.14.0');
    });

    it('should extract forge loader', () => {
      const index = { dependencies: { forge: '47.0.0' } };
      const result = preserveVersions(index);
      expect(result.ploader).toBe('forge');
    });

    it('should default to latest for missing minecraft', () => {
      const index = { dependencies: {} };
      const result = preserveVersions(index);
      expect(result.minecraft).toBe('latest');
    });
  });

  describe('convertMrpack', () => {
    it('should return error for invalid blob', async () => {
      const JSZip = (await import('jszip')).default;
      JSZip.loadAsync.mockRejectedValue(new Error('Invalid zip'));

      const blob = new Blob();
      const result = await convertMrpack(blob);
      expect(result.success).toBe(false);
    });
  });
});