'use client';

import { Suspense } from 'react';

import { QuickSleepConfirm } from '@/features/programs/QuickSleepConfirm';

export default function QuickSleepPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center p-6" />}>
      <QuickSleepConfirm />
    </Suspense>
  );
}
