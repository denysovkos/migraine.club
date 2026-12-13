import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignOutCleanup } from './SignOutCleanup';

const authState = { isLoaded: true, userId: null as string | null };
vi.mock('@clerk/nextjs', () => ({ useAuth: () => authState }));

const postMessage = vi.fn();
const unsubscribe = vi.fn(async () => true);

beforeEach(() => {
  localStorage.clear();
  authState.isLoaded = true;
  authState.userId = null;
  postMessage.mockReset();
  unsubscribe.mockClear();
  Object.defineProperty(window.navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve({ active: { postMessage }, pushManager: { getSubscription: async () => ({ unsubscribe }) } }),
    },
  });
});

describe('SignOutCleanup', () => {
  it('after a sign-out from a marketing page it clears the previous user\'s data and push subscription', async () => {
    localStorage.setItem('mc-offline-user', 'user_a');

    render(<SignOutCleanup />);

    await waitFor(() => expect(unsubscribe).toHaveBeenCalledTimes(1));

    expect(postMessage).toHaveBeenCalledWith({ type: 'CLEAR_USER_DATA' });
    expect(localStorage.getItem('mc-offline-user')).toBeNull();
  });

  it('does nothing for a visitor who was never signed in', async () => {
    render(<SignOutCleanup />);
    await new Promise(r => setTimeout(r, 0));

    expect(postMessage).not.toHaveBeenCalled();
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it('remembers a signed-in user without clearing anything', async () => {
    authState.userId = 'user_a';

    render(<SignOutCleanup />);
    await new Promise(r => setTimeout(r, 0));

    expect(localStorage.getItem('mc-offline-user')).toBe('user_a');
    expect(unsubscribe).not.toHaveBeenCalled();
  });
});
