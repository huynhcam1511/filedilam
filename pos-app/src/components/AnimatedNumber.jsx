import React, { useEffect, useRef, useState } from 'react';

const defaultFormatter = (v) => String(Math.round(Number(v) || 0));

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export default function AnimatedNumber({
  value = 0,
  formatter = defaultFormatter,
  duration = 320,
  enabled = true,
  className = '',
}) {
  const numericTarget = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [displayValue, setDisplayValue] = useState(numericTarget);
  const currentRef = useRef(numericTarget);
  const rafRef = useRef(null);

  useEffect(() => {
    if (rafRef.current && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const from = Number.isFinite(currentRef.current) ? currentRef.current : numericTarget;
    if (
      !enabled ||
      duration <= 0 ||
      from === numericTarget ||
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function'
    ) {
      currentRef.current = numericTarget;
      setDisplayValue(numericTarget);
      return undefined;
    }

    const minBound = Math.min(from, numericTarget);
    const maxBound = Math.max(from, numericTarget);
    const isIntegerTarget = Number.isInteger(numericTarget) && Number.isInteger(from);
    const startTime = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();

    const step = (nowArg) => {
      const now = typeof nowArg === 'number'
        ? nowArg
        : (typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now());
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.max(0, Math.min(1, elapsed / duration));
      const eased = progress >= 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      let nextVal = from + (numericTarget - from) * eased;
      nextVal = Math.max(minBound, Math.min(maxBound, nextVal));
      if (isIntegerTarget) {
        nextVal = Math.round(nextVal);
      }
      currentRef.current = nextVal;
      setDisplayValue(nextVal);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        currentRef.current = numericTarget;
        setDisplayValue(numericTarget);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [numericTarget, duration, enabled]);

  const formatFn = typeof formatter === 'function' ? formatter : defaultFormatter;
  const formatted = formatFn(displayValue);

  return (
    <span className={`tabular-nums ${className}`.trim()}>
      {formatted}
    </span>
  );
}
