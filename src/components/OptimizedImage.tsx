import { useState, type ImgHTMLAttributes } from 'react';
import { getOptimizedPhoto } from '@/lib/optimizedPhotos';

/** Shared lossless delivery with native lazy loading and original-on-error fallback. */
export default function OptimizedImage({ src = '', loading = 'lazy', decoding = 'async', onError, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const optimized = getOptimizedPhoto(src);
  return <img {...props} src={failedSource === src ? src : optimized} loading={loading} decoding={decoding} onError={event => {
    if (optimized !== src && failedSource !== src) setFailedSource(src);
    else onError?.(event);
  }} />;
}