import { useEffect } from "react";

/**
 * Re-runs `callback` when:
 * 1. The browser tab becomes visible again (user switches back)
 * 2. A custom "deal-updated" event is dispatched (e.g. after SignalR notification)
 */
export function useRefetchOnFocus(callback) {
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") callback();
    };

    const onDealUpdate = () => callback();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("deal-updated", onDealUpdate);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("deal-updated", onDealUpdate);
    };
  }, [callback]);
}

/** Call this anywhere to trigger a re-fetch on all listening pages */
export function notifyDealUpdated() {
  window.dispatchEvent(new Event("deal-updated"));
}
