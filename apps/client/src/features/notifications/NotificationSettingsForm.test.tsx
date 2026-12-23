import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationSettingsForm } from './NotificationSettingsForm';

vi.mock('next-intl', () => {
  // One function for every render, as in next-intl: the form reloads when it changes.
  const t = (key: string) => key;
  return { useTranslations: () => t };
});
vi.mock('@/libs/Env', () => ({ Env: { NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'key' } }));
vi.mock('@/features/email/EmailSettings', () => ({ EmailSettings: () => <div>email settings</div> }));

type Registration = { pushManager: { getSubscription: () => Promise<unknown> } };

const never = new Promise<never>(() => {});

function stubServiceWorker(getRegistration: () => Promise<Registration | undefined>) {
  Object.defineProperty(navigator, 'serviceWorker', { value: { ready: never, getRegistration }, configurable: true });
}

describe('NotificationSettingsForm', () => {
  beforeEach(() => {
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ alertsEnabled: false, hasLocation: false, timezone: null })));
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'serviceWorker');
    vi.unstubAllGlobals();
  });

  it('shows the email settings only once the push section above has its final size', async () => {
    let answer: (value: unknown) => void = () => {};
    stubServiceWorker(async () => ({ pushManager: { getSubscription: () => new Promise((resolve) => {
      answer = resolve;
    }) } }));
    render(<NotificationSettingsForm />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());

    // A button that moves while it is being pressed misses the click.
    expect(screen.queryByText('email settings')).not.toBeInTheDocument();

    answer(null);

    expect(await screen.findByText('status_disabled')).toBeInTheDocument();
    expect(screen.getByText('email settings')).toBeInTheDocument();
  });

  it('shows the email settings when no service worker ever becomes ready', async () => {
    stubServiceWorker(async () => undefined);
    render(<NotificationSettingsForm />);

    expect(await screen.findByText('status_disabled')).toBeInTheDocument();
    expect(screen.getByText('email settings')).toBeInTheDocument();
  });

  it('shows the email settings when the push status cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubServiceWorker(async () => {
      throw new Error('blocked');
    });
    render(<NotificationSettingsForm />);

    expect(await screen.findByText('status_disabled')).toBeInTheDocument();
    expect(screen.getByText('email settings')).toBeInTheDocument();
  });
});
