import type { Metadata } from 'next';

import { ClaimPatientButton } from '@/features/clinician/ClaimPatientButton';
import { ShareReportView } from '@/features/share/ShareReportView';

export const metadata: Metadata = {
  title: 'Migraine Report – Migraine Club',
  description: 'Secure telemedicine migraine report',
  // Prevent indexing of shared reports
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Public share page for doctors to view patient migraine data.
 *
 * Security features:
 * - No authentication required (token-based access)
 * - Token validation on server-side API, with a PIN if the patient set one
 * - Expiration checking
 * - Read-only view
 * - No tracking/analytics
 * - HTTPS enforced in production
 */
export default async function ShareReportPage(
  props: {
    params: Promise<{ token: string }>;
  },
) {
  const params = await props.params;
  // A verified doctor who is signed in can keep the link in their clinician portal.
  return <ShareReportView token={params.token} toolbar={pin => <ClaimPatientButton token={params.token} pin={pin} />} />;
}
