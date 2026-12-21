import type { ClinicianReportLanguage } from '@/services/reports/clinician/config';

import { useId } from 'react';
import { clinicianReportLanguages } from '@/services/reports/clinician/config';

// Each language under its own name, so it can be found from any app language.
const NAMES: Record<ClinicianReportLanguage, string> = { en: 'English', de: 'Deutsch' };

/** The language the doctor gets the report in, apart from the app's own. */
export function ReportLanguageSelect({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: ClinicianReportLanguage;
  onChange: (language: ClinicianReportLanguage) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-xs text-muted-foreground">{label}</label>
      <select
        id={id}
        className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-sm"
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value as ClinicianReportLanguage)}
      >
        {clinicianReportLanguages.map(language => (
          <option key={language} value={language}>{NAMES[language]}</option>
        ))}
      </select>
    </div>
  );
}
