// Turning web push on for this browser.

export function isIOS(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

/** Running as an installed app (PWA). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return (
    window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/** applicationServerKey wants the VAPID key as bytes. */
function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const toBase64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));

/**
 * Ask for permission, subscribe this browser and store the subscription.
 * Returns the permission answer: anything but 'granted' means nothing was
 * subscribed. Throws `fallbackError`, or the server's own message, on failure.
 */
export async function subscribeToPush(vapidKey: string, fallbackError: string): Promise<NotificationPermission> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return permission;
  }

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidKey),
  });
  const p256dh = subscription.getKey('p256dh');
  const auth = subscription.getKey('auth');
  if (!p256dh || !auth) {
    throw new Error(fallbackError);
  }

  const response = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      keys: { p256dh: toBase64(p256dh), auth: toBase64(auth) },
      expirationTime: subscription.expirationTime,
    }),
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || fallbackError);
  }
  return permission;
}
