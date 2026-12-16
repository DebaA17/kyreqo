import confetti from 'canvas-confetti';

export function isWinterSeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  const date = now.getDate();
  return (month === 10 && date >= 1) || month === 11 || month === 0 || (month === 1 && date <= 28);
}

export function isChristmasSeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  const date = now.getDate();
  return month === 11 && date >= 15 && date <= 26;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function triggerChristmasConfetti(): void {
  if (prefersReducedMotion()) return;

  try {
    const emojis = ['🎄', '🎅', '🎁', '⭐', '❄️'];
    const shapes =
      typeof confetti.shapeFromText === 'function'
        ? emojis.map(text => confetti.shapeFromText({ text, scalar: 2 }))
        : undefined;

    confetti({
      particleCount: 60,
      spread: 85,
      origin: { y: 0.25 },
      scalar: 1.5,
      ticks: 200,
      zIndex: 10000,
      ...(shapes ? { shapes } : {}),
    });
  } catch {
    void 0;
  }
}
