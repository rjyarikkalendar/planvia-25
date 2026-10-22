import { describe, expect, it } from 'vitest';
import { getOptimizedPhoto } from '@/lib/optimizedPhotos';
import verification from '@/assets/optimized/verification.json';
import catalogVerification from '@/assets/optimized/catalog-verification.json';

describe('lossless photo delivery', () => {
  it('serves the verified smaller copy for every optimized original', () => {
    for (const photo of [...verification.images, ...catalogVerification.images]) {
      expect(getOptimizedPhoto(photo.source)).toBe(photo.url);
      expect(photo.compressedBytes).toBeLessThan(photo.originalBytes);
      expect(photo.pixelsIdentical).toBe(true);
    }
  });

  it('preserves unknown and updated original URLs', () => {
    const original = verification.images[0].source;
    const updated = `${original}?updated=2026-10-18`;
    expect(getOptimizedPhoto(updated)).toBe(updated);
    expect(getOptimizedPhoto('')).toBe('');
  });
});