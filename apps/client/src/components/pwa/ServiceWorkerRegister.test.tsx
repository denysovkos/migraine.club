import messages from '@migraine/locales/en.json';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { warmAssetCache } from '@/libs/offline/warmAssetCache';

import { ServiceWorkerRegister } from './ServiceWorkerRegister';

vi.mock('@/libs/offline/warmAssetCache', () => ({ warmAssetCache: vi.fn(async () => []) }));

type Listener = (event: any) => void;

function emitter() {
  const listeners = new Map<string, Listener[]>();
  return {
    addEventListener: (type: string, fn: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type: string, fn: Listener) => listeners.set(type, (listeners.get(type) ?? []).filter(l => l !== fn)),
    emit: (type: string, event: any = {}) => (listeners.get(type) ?? []).forEach(fn => fn(event)),
  };
}

function fakeWorker(state = 'installing') {
  return { ...emitter(), state, postMessage: vi.fn() };
}

function setup({ controller = true, waiting = null as ReturnType<typeof fakeWorker> | null } = {}) {
  const registration: any = { ...emitter(), installing: null, waiting, update: vi.fn(async () => {}) };
  const container: any = {
    ...emitter(),
    controller: controller ? {} : null,
    register: vi.fn(async () => registration),
  };
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
  const reload = vi.fn();
  Object.defineProperty(window, 'location', { value: { ...window.location, reload }, configurable: true });
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ServiceWorkerRegister />
    </NextIntlClientProvider>,
  );
  return { registration, container, reload };
}

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
}

describe('ServiceWorkerRegister', () => {
  const location = window.location;

  beforeEach(() => {
    Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { value: location, configurable: true });
  });

  it('registers the service worker for the whole site', async () => {
    const { container } = setup();
    await flush();

    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });
  });

  it('offers a new version instead of switching to it in the middle of a session', async () => {
    const { registration } = setup();
    await flush();
    const worker = fakeWorker();
    registration.installing = worker;

    act(() => registration.emit('updatefound'));
    worker.state = 'installed';
    act(() => worker.emit('statechange'));

    expect(screen.getByText('A new version of the app is ready.')).toBeInTheDocument();
    expect(worker.postMessage).not.toHaveBeenCalled();
  });

  it('also offers a version that was already waiting when the app opened', async () => {
    setup({ waiting: fakeWorker('installed') });
    await flush();

    expect(screen.getByRole('button', { name: 'Update now' })).toBeInTheDocument();
  });

  it('switches and reloads once the user accepts', async () => {
    const user = userEvent.setup();
    const waiting = fakeWorker('installed');
    const { container, reload } = setup({ waiting });
    await flush();

    await user.click(screen.getByRole('button', { name: 'Update now' }));

    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reload).not.toHaveBeenCalled();

    act(() => container.emit('controllerchange'));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('can be put off: the new version then starts with the next launch', async () => {
    const user = userEvent.setup();
    const waiting = fakeWorker('installed');
    setup({ waiting });
    await flush();

    await user.click(screen.getByRole('button', { name: 'Later' }));

    expect(screen.queryByText('A new version of the app is ready.')).not.toBeInTheDocument();
    expect(waiting.postMessage).not.toHaveBeenCalled();
  });

  it('says nothing on the first install, when no version was running', async () => {
    const { registration } = setup({ controller: false });
    await flush();
    const worker = fakeWorker();
    registration.installing = worker;
    act(() => registration.emit('updatefound'));
    worker.state = 'installed';
    act(() => worker.emit('statechange'));

    expect(screen.queryByText('A new version of the app is ready.')).not.toBeInTheDocument();
  });

  it('does not reload when the controller changes without the user asking', async () => {
    const { container, reload } = setup();
    await flush();

    act(() => container.emit('controllerchange'));

    expect(reload).not.toHaveBeenCalled();
  });

  it('hands the first worker the files the page already loaded, once', async () => {
    vi.mocked(warmAssetCache).mockClear();
    const { container, reload } = setup({ controller: false });
    await flush();

    container.controller = {};
    act(() => container.emit('controllerchange'));
    act(() => container.emit('controllerchange'));

    expect(warmAssetCache).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not re-request files when a worker replaces another one', async () => {
    vi.mocked(warmAssetCache).mockClear();
    const { container } = setup();
    await flush();

    act(() => container.emit('controllerchange'));

    expect(warmAssetCache).not.toHaveBeenCalled();
  });

  it('reloads when the service worker finds the session has ended', async () => {
    const { container, reload } = setup();
    await flush();

    act(() => container.emit('message', { data: { type: 'SESSION_ENDED' } }));

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
