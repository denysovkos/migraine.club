'use client';

import { useParams } from 'next/navigation';

import { DeviceCheckIn } from '@/features/deviceTreatments/DeviceCheckIn';

// The build calls page functions without a React renderer (to find static
// redirects), so hooks live in a child component.
function DeviceCheckInRoute() {
  const params = useParams();
  return <DeviceCheckIn id={params.id as string} />;
}

export default function DeviceCheckInPage() {
  return <DeviceCheckInRoute />;
}
