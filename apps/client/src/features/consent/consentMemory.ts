const KEY = 'mc-consent-version';

/**
 * The consent wording the server last confirmed for the account on this
 * device. Without a connection the consent can't be checked, and someone who
 * gave it must still get to their diary and log an attack. The server stays
 * the judge: it is asked every time the app opens, and refuses any write
 * without consent. Cleared on withdrawal, sign-out and account switch.
 */
export function readConfirmedConsent(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberConsent(version: string | null) {
  try {
    if (version) {
      window.localStorage.setItem(KEY, version);
    } else {
      window.localStorage.removeItem(KEY);
    }
  } catch {
    // Storage blocked: the consent is then only known while online.
  }
}
