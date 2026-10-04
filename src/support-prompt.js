const sessionKey = 'mus1c.support.dismissed.v1';

// This is an optional invitation, never an authentication or access check.
export function createSupportPrompt(storage) {
  let dismissed = false;
  try { storage ??= globalThis.sessionStorage; dismissed = storage?.getItem(sessionKey) === '1'; } catch {}
  return {
    get pending() { return !dismissed; },
    dismiss() {
      dismissed = true;
      try { storage?.setItem(sessionKey, '1'); } catch {}
    }
  };
}
