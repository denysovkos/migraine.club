'use client';

import { useParams } from 'next/navigation';

import { DoseCheckIn } from '@/features/doseCheckIn/DoseCheckIn';

// The build calls page functions without a React renderer (to find static
// redirects), so hooks live in a child component.
function DoseCheckInRoute() {
  const params = useParams();
  return <DoseCheckIn doseId={params.id as string} />;
}

export default function DoseCheckInPage() {
  return <DoseCheckInRoute />;
}
