import en from '@migraine/locales/en.json';
import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readFirstEntry } from './firstEntryDraft';
import { StartEntry } from './StartEntry';

const push = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ isSignedIn: false }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@clerk/nextjs', () => ({ useAuth: () => auth }));

function renderStart() {
  render(<NextIntlClientProvider locale="en" messages={en as never}><StartEntry /></NextIntlClientProvider>);
}

const proceed = () => fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
const pickSevere = () => fireEvent.click(screen.getByRole('button', { name: /Severe/ }));

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  auth.isSignedIn = false;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('StartEntry', () => {
  it('keeps the entry on the device, sends nothing, and opens sign-up', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderStart();
    pickSevere();
    proceed();

    expect(readFirstEntry()).toMatchObject({ intensity: 4, endedAt: null });
    expect(push).toHaveBeenCalledWith('/sign-up');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('takes a signed-in visitor straight to saving it', () => {
    auth.isSignedIn = true;
    renderStart();
    pickSevere();
    proceed();

    expect(push).toHaveBeenCalledWith('/onboarding');
  });

  it('asks for the pain level', () => {
    renderStart();
    proceed();

    expect(screen.getByRole('alert')).toHaveTextContent('Choose a pain level.');
    expect(push).not.toHaveBeenCalled();
  });

  it('refuses a start in the future', () => {
    renderStart();
    pickSevere();
    fireEvent.change(screen.getByLabelText('When did it start?'), { target: { value: '2999-01-01T10:00' } });
    proceed();

    expect(screen.getByRole('alert')).toHaveTextContent('can\'t be in the future');
    expect(readFirstEntry()).toBeNull();
  });

  it('checks the end of an attack that is over', () => {
    renderStart();
    pickSevere();
    fireEvent.click(screen.getByRole('button', { name: 'It is over' }));
    fireEvent.change(screen.getByLabelText('When did it start?'), { target: { value: '2026-01-02T10:00' } });
    fireEvent.change(screen.getByLabelText('When did it end?'), { target: { value: '2026-01-02T09:00' } });
    proceed();

    expect(screen.getByRole('alert')).toHaveTextContent('The end must be after the start.');

    fireEvent.change(screen.getByLabelText('When did it end?'), { target: { value: '2026-01-02T12:00' } });
    proceed();

    expect(readFirstEntry()?.endedAt).toBe(new Date('2026-01-02T12:00').toISOString());
  });

  it('says so when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    renderStart();
    pickSevere();
    proceed();

    expect(screen.getByRole('alert')).toHaveTextContent('Your browser blocks storage');
    expect(push).not.toHaveBeenCalled();
  });
});
