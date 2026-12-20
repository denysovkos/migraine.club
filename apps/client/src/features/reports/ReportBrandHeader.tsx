import { LogoMark } from '@/templates/LogoMark';
import { AppConfig } from '@/utils/AppConfig';
import { useLightThemeForPrint } from './useLightThemeForPrint';

/**
 * The logo lockup at the top of every printable report: the mark and name
 * on the left, the document's kind on the right. It shows on screen too, so
 * the preview matches the printed page.
 */
export const ReportBrandHeader = (props: { label?: string }) => {
  useLightThemeForPrint();
  return (
    <div className="flex items-center justify-between gap-4 border-b pb-3" data-testid="report-brand-header">
      <div className="flex items-center gap-2.5">
        <LogoMark className="size-8 shrink-0 text-foreground" accent="hsl(var(--primary))" />
        <div className="leading-tight">
          <div className="text-base font-semibold">{AppConfig.name}</div>
          <div className="text-xs text-muted-foreground">migraine.club</div>
        </div>
      </div>
      {props.label && (
        <span className="rounded-full bg-primary/10 px-3 py-1 text-right text-[11px] font-medium uppercase tracking-wider text-primary">
          {props.label}
        </span>
      )}
    </div>
  );
};
