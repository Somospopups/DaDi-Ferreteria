"use client";

import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from "react";

/** Minimal compat stub used by chart hooks/components. */
export function useScheduledTooltip<T>(externalSet?: (value: T | null) => void) {
  const [tooltipData, setTooltipDataState] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKey = useRef<string | null>(null);

  const setValue = useCallback(
    (value: SetStateAction<T | null>) => {
      setTooltipDataState((prev) => {
        const next = typeof value === "function" ? (value as (p: T | null) => T | null)(prev) : value;
        externalSet?.(next);
        return next;
      });
    },
    [externalSet]
  );

  const cancelHide = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const clearTooltip = useCallback(() => {
    cancelHide();
    lastKey.current = null;
    setValue(null);
  }, [cancelHide, setValue]);

  const scheduleTooltip = useCallback(
    (value: T) => {
      cancelHide();
      const key = JSON.stringify(value);
      if (lastKey.current === key) return;
      lastKey.current = key;
      setValue(value);
    },
    [cancelHide, setValue]
  );

  const resetTooltipDedupe = useCallback(() => {
    lastKey.current = null;
  }, []);

  const setTooltipData: Dispatch<SetStateAction<T | null>> = useCallback(
    (value) => {
      cancelHide();
      lastKey.current = null;
      setValue(value);
    },
    [cancelHide, setValue]
  );

  return { tooltipData, setTooltipData, scheduleTooltip, clearTooltip, resetTooltipDedupe, cancelHide };
}
