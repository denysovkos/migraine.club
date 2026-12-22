'use client';

import type { DeviceAnswer } from './deviceApi';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/Helpers';
import { DEVICE_ANSWERS } from './deviceApi';

/** The three answers to "did it help?". */
export function AnswerButtons({ label, value, disabled, onAnswer, className }: {
  label: string;
  value: DeviceAnswer | null;
  disabled?: boolean;
  onAnswer: (answer: DeviceAnswer) => void;
  className?: string;
}) {
  const t = useTranslations('DeviceTreatments');
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
      {DEVICE_ANSWERS.map(answer => (
        <Button
          key={answer}
          type="button"
          className={cn('h-auto min-h-11 whitespace-normal px-2', className)}
          variant={value === answer ? 'default' : 'outline'}
          aria-pressed={value === answer}
          disabled={disabled}
          onClick={() => onAnswer(answer)}
        >
          {t(answer)}
        </Button>
      ))}
    </div>
  );
}
