import { useEffect, useMemo } from 'react';
import Snowfall from 'react-snowfall';
import {
  isChristmasSeason,
  isWinterSeason,
  prefersReducedMotion,
  triggerChristmasConfetti,
} from '../utils/seasonal';

const CHRISTMAS_STORAGE_KEY = 'kyreqo-christmas-confetti';

export default function SeasonalSnowfall() {
  const now = new Date();
  const winterActive = isWinterSeason(now);
  const christmasActive = isChristmasSeason(now);
  const reducedMotion = prefersReducedMotion();

  useEffect(() => {
    if (!christmasActive || reducedMotion) return;

    try {
      if (sessionStorage.getItem(CHRISTMAS_STORAGE_KEY)) return;
      const timer = setTimeout(() => {
        sessionStorage.setItem(CHRISTMAS_STORAGE_KEY, '1');
        triggerChristmasConfetti();
      }, 500);
      return () => clearTimeout(timer);
    } catch {
      void 0;
    }
  }, [christmasActive, reducedMotion]);

  const snowflakeImages = useMemo(() => {
    const snowflakeImage = new Image();
    snowflakeImage.src = '/snowflake.png';
    return [snowflakeImage];
  }, []);

  if (!winterActive || reducedMotion) {
    return null;
  }

  return (
    <Snowfall
      style={{
        position: 'fixed',
        width: '100vw',
        height: '100vh',
        zIndex: 9999,
        pointerEvents: 'none',
      }}
      snowflakeCount={100}
      images={snowflakeImages}
      speed={[0.5, 2.0]}
      wind={[-0.5, 1.5]}
      rotationSpeed={[0, 0]}
      enable3DRotation={true}
      radius={[5, 10]}
    />
  );
}
