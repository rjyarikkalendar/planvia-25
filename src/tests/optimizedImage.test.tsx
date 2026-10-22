import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import OptimizedImage from '@/components/OptimizedImage';
import verification from '@/assets/optimized/verification.json';

afterEach(cleanup);
describe('Shared original-preserving photo delivery', () => {
  it('falls back to the original when a derivative fails', () => {
    const photo = verification.images[0];
    render(<OptimizedImage src={photo.source} alt="Place" />);
    const image = screen.getByRole('img');
    expect(image.getAttribute('src')).toBe(photo.url);
    fireEvent.error(image);
    expect(image.getAttribute('src')).toBe(photo.source);
  });
  it('uses the new exact source after a previous derivative failure', () => {
    const photo = verification.images[0];
    const next = verification.images[1];
    const view = render(<OptimizedImage src={photo.source} alt="Place" />);
    fireEvent.error(screen.getByRole('img'));
    view.rerender(<OptimizedImage src={next.source} alt="Place" />);
    expect(screen.getByRole('img').getAttribute('src')).toBe(next.url);
  });
});