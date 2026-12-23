import type { AccessEntry } from './AccessLog';
import en from '@migraine/locales/en.json';
import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AccessLog } from './AccessLog';

function answer(...responses: (AccessEntry[] | number)[]) {
  const mock = vi.fn();
  for (const r of responses) {
    mock.mockResolvedValueOnce(typeof r === 'number' ? new Response('{}', { status: r }) : new Response(JSON.stringify({ entries: r })));
  }
  vi.stubGlobal('fetch', mock);
}

function renderLog() {
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Berlin">
      <AccessLog />
    </NextIntlClientProvider>,
  );
}

const entry: AccessEntry = { event: 'share_opened', lastAt: '2027-03-09T09:00:00.000Z', times: 1, linkName: '', clinicianName: '' };

describe('AccessLog', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says who opened what, when and how often', async () => {
    answer([
      { ...entry, event: 'clinician_opened', times: 3, linkName: 'Neuro visit', clinicianName: 'Dr. Ada Weiss' },
      { ...entry, event: 'exported' },
    ]);
    renderLog();

    const [doctor, exported] = await screen.findAllByRole('listitem');

    expect(doctor).toHaveTextContent('Report opened by a doctor');
    expect(doctor).toHaveTextContent('Dr. Ada Weiss · Neuro visit');
    expect(doctor).toHaveTextContent('3 times');
    expect(doctor).toHaveTextContent('Mar 9, 2027, 10:00');
    expect(exported).toHaveTextContent('Data exported from your account');
    expect(exported).not.toHaveTextContent('time');
  });

  it('says so when nobody accessed anything', async () => {
    answer([]);
    renderLog();

    expect(await screen.findByText('Nobody has accessed your data yet.')).toBeInTheDocument();
  });

  it('does not pass a failure off as an empty list, and loads again', async () => {
    answer(500, [entry]);
    renderLog();

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn\'t load the list.');
    expect(screen.queryByText('Nobody has accessed your data yet.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Shared link opened')).toBeInTheDocument();
  });
});
