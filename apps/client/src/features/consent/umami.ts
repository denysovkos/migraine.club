export const UMAMI_SRC = '/umami/script.js';
export const UMAMI_BEFORE_SEND = 'umamiBeforeSend';

type Payload = { url?: string; referrer?: string } & Record<string, unknown>;

/** Path segments that may name a record or grant access: numbers, UUIDs and long tokens (which unlike blog addresses have capitals). */
const SECRET_SEGMENT = /^(?:\d+|[0-9a-fA-F-]{32,36}|(?=.*[A-Z])[\w-]{20,})$/;

/** Keeps the page and the campaign of an address on this site, and drops ids, tokens and everything else. */
function pageOnly(address: string): string {
  let url: URL;
  try {
    url = new URL(address, window.location.origin);
  } catch {
    return '';
  }
  if (url.origin !== window.location.origin) {
    return url.origin;
  }
  const path = url.pathname.split('/').map(part => (SECRET_SEGMENT.test(part) ? ':id' : part)).join('/');
  const campaign = new URLSearchParams([...url.searchParams].filter(([key]) => key.startsWith('utm_'))).toString();
  return campaign ? `${path}?${campaign}` : path;
}

/** Umami calls this for everything it is about to send (`data-before-send`). */
export function umamiBeforeSend(_type: string, payload: Payload): Payload {
  return {
    ...payload,
    ...(payload.url && { url: pageOnly(payload.url) }),
    ...(payload.referrer && { referrer: pageOnly(payload.referrer) }),
  };
}

// The script looks it up by name.
Object.assign(globalThis, { [UMAMI_BEFORE_SEND]: umamiBeforeSend });
