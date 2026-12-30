// A tiny event channel between the API layer (plain code, outside React) and
// AuthProvider (React). The API layer cannot navigate, so it only announces
// what happened and AuthProvider decides what the screen does.

export type AuthEvent = "session-expired" | "password-change-required";

type Listener = () => void;

const listeners: Record<AuthEvent, Set<Listener>> = {
  "session-expired": new Set(),
  "password-change-required": new Set(),
};

// Returns a function that removes the listener again.
export function onAuthEvent(event: AuthEvent, listener: Listener): () => void {
  listeners[event].add(listener);
  return () => {
    listeners[event].delete(listener);
  };
}

export function emitAuthEvent(event: AuthEvent): void {
  for (const listener of [...listeners[event]]) listener();
}
