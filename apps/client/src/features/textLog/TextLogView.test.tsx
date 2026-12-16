import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const saveMock = vi.fn();
vi.mock('./textLogApi', () => ({
  fetchKnownMedications: async () => [{ id: 'suma', label: 'Sumatriptan', isAcute: true }],
  saveParsedLog: saveMock,
}));

const { TextLogView } = await import('./TextLogView');

beforeEach(() => {
  saveMock.mockReset();
});

afterEach(() => {
  Reflect.deleteProperty(window, 'webkitSpeechRecognition');
});

describe('TextLogView', () => {
  it('shows what was understood and saves it on confirm', async () => {
    saveMock.mockResolvedValue({ attack: 'saved', doses: 1, queued: false });
    render(<TextLogView />);
    await act(async () => {});

    fireEvent.change(screen.getByLabelText('input_label'), { target: { value: 'migraine 2 hours ago, pain 4, took sumatriptan 50 mg' } });
    fireEvent.click(screen.getByRole('button', { name: 'check' }));

    const preview = screen.getByTestId('text-log-preview');

    expect(preview).toHaveTextContent('migraine_started');
    expect(preview).toHaveTextContent('intensity(4)');
    expect(preview).toHaveTextContent('took(Sumatriptan) 50 mg');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'confirm' }));
    });

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock.mock.calls[0]![0].doses[0].medication.id).toBe('suma');
    expect(screen.getByRole('status')).toHaveTextContent('saved');
  });

  it('says when nothing was found, and reports a failed save', async () => {
    saveMock.mockRejectedValue(new Error('x'));
    render(<TextLogView />);
    await act(async () => {});

    fireEvent.change(screen.getByLabelText('input_label'), { target: { value: 'all good' } });
    fireEvent.click(screen.getByRole('button', { name: 'check' }));

    expect(screen.getByTestId('text-log-nothing')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'confirm' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('input_label'), { target: { value: 'headache' } });
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'confirm' }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('save_error');
  });

  it('offers the microphone only where the browser can listen, and fills the text', async () => {
    const { unmount } = render(<TextLogView />);
    await act(async () => {});

    expect(screen.queryByRole('button', { name: 'speak' })).not.toBeInTheDocument();

    unmount();
    let instance: any;
    class FakeRecognition {
      onresult: any = null;
      onend: any = null;
      onerror: any = null;
      start = vi.fn();
      stop = vi.fn(() => this.onend?.());
      constructor() {
        // eslint-disable-next-line ts/no-this-alias -- the test drives this instance
        instance = this;
      }
    }
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: FakeRecognition, configurable: true });
    render(<TextLogView />);
    await act(async () => {});

    fireEvent.click(screen.getByRole('button', { name: 'speak' }));

    expect(instance.lang).toBe('en-US');

    act(() => instance.onresult({ results: [[{ transcript: 'migraine since 1 hour' }]] }));

    expect(screen.getByLabelText('input_label')).toHaveValue('migraine since 1 hour');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'stop_listening' }));
    });

    expect(instance.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'speak' })).toBeInTheDocument();
  });
});
