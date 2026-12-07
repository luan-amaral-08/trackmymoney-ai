import { useCallback, useEffect, useRef, useState } from 'react';

export function useTransientMessage(durationMs = 4000) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const announce = useCallback((nextMessage: string) => {
    setMessage(nextMessage);
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setMessage(null);
      timer.current = undefined;
    }, durationMs);
  }, [durationMs]);

  useEffect(() => () => {
    if (timer.current !== undefined) clearTimeout(timer.current);
  }, []);

  return { message, announce };
}
