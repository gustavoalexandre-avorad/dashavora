import { useCallback, useRef, useState } from "react";

/** Runs one async action at a time; repeated calls while it runs are ignored (double submit guard). */
export function useSingleFlight() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try { await action(); } finally { running.current = false; setBusy(false); }
  }, []);
  return { busy, run };
}
