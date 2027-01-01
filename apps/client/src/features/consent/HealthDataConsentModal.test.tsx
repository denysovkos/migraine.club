import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { HealthDataConsentModal } from './HealthDataConsentModal';

vi.mock('@/features/legal/ProjectNotice', () => ({ ProjectNotice: () => <p>project notice</p> }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

describe('HealthDataConsentModal', () => {
  it('needs the terms and the health-data consent separately', () => {
    const onConsent = vi.fn();
    render(<HealthDataConsentModal onConsent={onConsent} />);
    const submit = screen.getByRole('button', { name: 'submit_button' });
    const [terms, health] = screen.getAllByRole('checkbox');

    expect(screen.getByText('project notice')).toBeInTheDocument();
    expect(terms).not.toBeChecked();
    expect(health).not.toBeChecked();

    fireEvent.click(terms!);

    expect(submit).toBeDisabled();

    fireEvent.click(health!);
    fireEvent.click(terms!);

    expect(submit).toBeDisabled();

    fireEvent.click(terms!);
    fireEvent.click(submit);

    expect(onConsent).toHaveBeenCalledTimes(1);
  });

  it('says so when the consent could not be saved', async () => {
    render(<HealthDataConsentModal onConsent={async () => false} />);
    screen.getAllByRole('checkbox').forEach(box => fireEvent.click(box));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'submit_button' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('submit_failed');
  });
});
