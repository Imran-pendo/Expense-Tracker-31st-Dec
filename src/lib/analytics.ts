// Thin wrapper around the Pendo agent's Track Events API.
// The agent is loaded by the Pendo install snippet. When it is missing (local dev,
// ad blockers) tracking is a no-op, and tracking errors never break app flows.

type TrackPropertyValue = string | number | boolean | string[] | number[];

export type TrackProperties = Record<string, TrackPropertyValue>;

interface PendoAgent {
  track: (eventName: string, properties?: TrackProperties) => void;
}

declare global {
  interface Window {
    pendo?: PendoAgent;
  }
}

export function trackEvent(eventName: string, properties?: TrackProperties): void {
  try {
    const pendo = window.pendo;
    if (!pendo || typeof pendo.track !== "function") return;
    pendo.track(eventName, properties);
  } catch {
    // Analytics failures must not affect the user flow.
  }
}
