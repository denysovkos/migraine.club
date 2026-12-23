import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ isClinician: true, claim: vi.fn() }));

vi.mock('./clinicianApi', async (importOriginal) => {
  const real = await importOriginal<typeof import('./clinicianApi')>();
  return { ...real, useIsClinician: () => mocks.isClinician, claimSharedPatient: mocks.claim };
});
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

const { ClaimPatientButton } = await import('./ClaimPatientButton');
const { ClaimError } = await import('./clinicianApi');

beforeEach(() => {
  mocks.isClinician = true;
  mocks.claim.mockReset();
});

describe('ClaimPatientButton', () => {
  it('shows nothing to anyone but a verified doctor', () => {
    mocks.isClinician = false;
    const { container } = render(<ClaimPatientButton token="tok" />);

    expect(container).toBeEmptyDOMElement();
  });

  it('adds the patient and links to the portal', async () => {
    mocks.claim.mockResolvedValue('id-1');
    render(<ClaimPatientButton token="tok" />);

    await userEvent.click(screen.getByRole('button', { name: /claim_button/ }));

    expect(mocks.claim).toHaveBeenCalledWith('tok', null);
    expect(await screen.findByRole('status')).toHaveTextContent('claim_done');
    expect(screen.getByRole('link', { name: 'open_portal' })).toHaveAttribute('href', '/dashboard/clinician');
  });

  it('explains a refusal and lets the doctor try again', async () => {
    mocks.claim.mockRejectedValue(new ClaimError('ALREADY_CLAIMED'));
    render(<ClaimPatientButton token="tok" />);

    await userEvent.click(screen.getByRole('button', { name: /claim_button/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('claim_error_ALREADY_CLAIMED');
    expect(screen.getByRole('button', { name: /claim_button/ })).toBeEnabled();
  });

  it('reports an unexpected error as FAILED', async () => {
    mocks.claim.mockRejectedValue(new Error('boom'));
    render(<ClaimPatientButton token="tok" />);

    await userEvent.click(screen.getByRole('button', { name: /claim_button/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('claim_error_FAILED');
  });
});
