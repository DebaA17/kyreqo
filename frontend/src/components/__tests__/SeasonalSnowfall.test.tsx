import '@testing-library/jest-dom';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SeasonalSnowfall from '../SeasonalSnowfall';
import confetti from 'canvas-confetti';

vi.mock('react-snowfall', () => ({
  default: ({ snowflakeCount, images }: { snowflakeCount: number; images: HTMLImageElement[] }) => (
    <div data-testid="snowfall" data-count={snowflakeCount} data-images={images.length} />
  ),
}));

vi.mock('canvas-confetti', () => {
  const fn = vi.fn() as ReturnType<typeof vi.fn> & {
    shapeFromText: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  fn.shapeFromText = vi.fn(({ text }: { text: string }) => ({ type: 'text', text }));
  fn.create = vi.fn(() => fn);
  return { default: fn };
});

describe('SeasonalSnowfall', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing outside winter season', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 15));

    const { container } = render(<SeasonalSnowfall />);
    expect(container.firstChild).toBeNull();
    expect(confetti).not.toHaveBeenCalled();
  });

  it('renders standard winter snowfall in January without confetti', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15));

    render(<SeasonalSnowfall />);
    const el = screen.getByTestId('snowfall');
    expect(el).toHaveAttribute('data-count', '100');
    expect(el).toHaveAttribute('data-images', '1');
    expect(confetti).not.toHaveBeenCalled();
  });

  it('triggers Christmas emoji confetti once per session from Dec 15 to Dec 26', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16));

    const { rerender } = render(<SeasonalSnowfall />);
    expect(screen.getByTestId('snowfall')).toBeInTheDocument();
    vi.advanceTimersByTime(600);
    expect(confetti).toHaveBeenCalledTimes(3);

    rerender(<SeasonalSnowfall />);
    vi.advanceTimersByTime(600);
    expect(confetti).toHaveBeenCalledTimes(3);
  });
});
