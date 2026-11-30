import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createDownloadService, DownloadError, defaultDownloadService } from '../../src/services/downloader.js';

describe('Downloader Service', () => {
  let service;

  beforeEach(() => {
    service = createDownloadService({ maxRetries: 0 });
    vi.clearAllMocks();
  });

  describe('DownloadError', () => {
    it('should create error with correct properties', () => {
      const err = new DownloadError('Test error', { code: 'TEST', url: 'http://test.com', file: 'test.txt' });
      expect(err.message).toBe('Test error');
      expect(err.code).toBe('TEST');
      expect(err.url).toBe('http://test.com');
      expect(err.file).toBe('test.txt');
      expect(err.retryable).toBe(true);
    });

    it('should set retryable to false when specified', () => {
      const err = new DownloadError('Test error', { code: 'TEST', retryable: false });
      expect(err.retryable).toBe(false);
    });
  });

  describe('createDownloadService', () => {
    it('should create service with default config', () => {
      const svc = createDownloadService();
      expect(svc).toHaveProperty('downloadFile');
      expect(svc).toHaveProperty('downloadFiles');
      expect(svc).toHaveProperty('writeToDisk');
      expect(svc.config).toEqual(expect.objectContaining({
        concurrency: 4,
        maxRetries: 3,
        verifyHash: true,
      }));
    });

    it('should override default config', () => {
      const svc = createDownloadService({ concurrency: 2, maxRetries: 1 });
      expect(svc.config.concurrency).toBe(2);
      expect(svc.config.maxRetries).toBe(1);
    });
  });

  describe('downloadFiles', () => {
    it('should return empty results for empty file list', async () => {
      const result = await service.downloadFiles([]);
      expect(result.results).toEqual([]);
      expect(result.failed).toEqual([]);
      expect(result.total).toBe(0);
    });
  });
});