import type { AcuteAssessment } from '@/features/quickAdd/acuteMedsApi';
import messages from '@migraine/locales/en.json';
import { act, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AcuteAssessmentView } from './AcuteAssessmentView';

const { fetchAcuteAssessment } = vi.hoisted(() => ({ fetchAcuteAssessment: vi.fn<() => Promise<AcuteAssessment>>() }));

vi.mock('@/features/quickAdd/acuteMedsApi', () => ({ fetchAcuteAssessment }));

const medication = (over: Partial<AcuteAssessment['medications'][number]> = {}) => ({
  medicationId: 'm1',
  medicationLabel: 'Sumatriptan',
  treatments: 5,
  judged: 4,
  worked: 3,
  woreOff: 1,
  partly: 0,
  notHelped: 0,
  unanswered: 1,
  backToNormal: 2,
  verdict: 'WORKS' as const,
  ...over,
});

function show(over: Partial<AcuteAssessment>) {
  fetchAcuteAssessment.mockResolvedValue({ days: 90, minJudged: 4, medications: [], openQuestions: [], ...over });
  return render(
    <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" messages={messages}>
      <AcuteAssessmentView />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  fetchAcuteAssessment.mockReset();
});

describe('AcuteAssessmentView', () => {
  it('shows a medication that works, and only the groups that have something in them', async () => {
    show({ medications: [medication()] });
    const card = await screen.findByRole('article', { name: 'Sumatriptan' });

    expect(within(card).getByText('3 of 4')).toBeInTheDocument();
    expect(within(card).getByText(/^Helped in at least 3 of 4/)).toBeInTheDocument();
    expect(within(card).getByText('Helped, then the pain came back')).toBeInTheDocument();
    expect(within(card).queryByText('Didn\'t help')).not.toBeInTheDocument();
  });

  it('points to the doctor when a medication falls short, and waits for enough answers', async () => {
    show({ medications: [
      medication({ worked: 1, notHelped: 2, verdict: 'FALLS_SHORT' }),
      medication({ medicationId: 'm2', medicationLabel: 'Ibuprofen', judged: 0, worked: 0, woreOff: 0, verdict: 'TOO_FEW' }),
    ] });

    expect(await screen.findByText(/You can show these numbers to your doctor/)).toBeInTheDocument();

    const ibuprofen = screen.getByRole('article', { name: 'Ibuprofen' });

    expect(within(ibuprofen).getByText('0 of 4 answered treatments needed for this comparison.')).toBeInTheDocument();
    expect(within(ibuprofen).queryByText('0 of 0')).not.toBeInTheDocument();
  });

  it('links to doses that still have a question', async () => {
    show({ medications: [medication()], openQuestions: [{ doseId: 'd7', medicationLabel: 'Sumatriptan', takenAt: '2026-12-19T10:00:00Z' }] });

    expect(await screen.findByRole('link', { name: /Sumatriptan.*Answer/ })).toHaveAttribute('href', '/quick/dose/d7');
  });

  it('shows nothing without acute doses, and says when loading fails', async () => {
    const { container, unmount } = show({});
    await act(async () => {});

    expect(container).toBeEmptyDOMElement();

    unmount();
    fetchAcuteAssessment.mockRejectedValue(new Error('boom'));
    render(
      <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" messages={messages}>
        <AcuteAssessmentView />
      </NextIntlClientProvider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn\'t load this.');
  });
});
