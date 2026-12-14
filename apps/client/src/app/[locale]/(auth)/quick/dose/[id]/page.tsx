'use client';

import { useParams } from 'next/navigation';

import { DoseCheckIn } from '@/features/doseCheckIn/DoseCheckIn';

export default function DoseCheckInPage() {
  const params = useParams();
  return <DoseCheckIn doseId={params.id as string} />;
}
