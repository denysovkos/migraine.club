'use client';

import { HealthDataConsentGuard } from '@/features/consent';
import { OnboardingFlow } from '@/features/firstEntry/OnboardingFlow';
import { SnackbarViewport } from '@/features/snackbar';

export default function OnboardingPage() {
  return (
    <HealthDataConsentGuard>
      <OnboardingFlow />
      <SnackbarViewport />
    </HealthDataConsentGuard>
  );
}
