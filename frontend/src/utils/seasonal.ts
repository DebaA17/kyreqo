import confetti from 'canvas-confetti';

let confettiInstance: confetti.CreateTypes | null = null;

function getConfetti(): confetti.CreateTypes {
  if (!confettiInstance) {
    confettiInstance = confetti.create(undefined, {
      resize: true,
      useWorker: false,
    });
  }
  return confettiInstance;
}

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
    const fire = getConfetti();
    const colors = ['#ef4444', '#10b981', '#fbbf24', '#ffffff', '#6366f1'];
    const emojis = ['🎄', '🎅', '🎁', '❄️', '✨'];
    const emojiShapes =
      typeof confetti.shapeFromText === 'function'
        ? emojis.map(text => confetti.shapeFromText({ text, scalar: 2.2 }))
        : [];

    fire({
      particleCount: 45,
      angle: 60,
      spread: 65,
      origin: { x: 0, y: 0.65 },
      colors,
      zIndex: 10000,
    });

    fire({
      particleCount: 45,
      angle: 120,
      spread: 65,
      origin: { x: 1, y: 0.65 },
      colors,
      zIndex: 10000,
    });

    if (emojiShapes.length > 0) {
      fire({
        particleCount: 28,
        spread: 100,
        startVelocity: 38,
        origin: { x: 0.5, y: 0.35 },
        shapes: emojiShapes,
        scalar: 1.8,
        ticks: 220,
        zIndex: 10000,
      });
    }
  } catch {
    void 0;
  }
}
