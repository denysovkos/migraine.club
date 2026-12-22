'use client';

import type { ClinicianReportConfig } from '@/services/reports/clinician/config';
import { DateTime } from 'luxon';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requestClinicianReportPdf } from '@/features/reports/clinician/clinicianPdf';
import { ReportLanguageSelect } from '@/features/reports/clinician/ReportLanguageSelect';
import {
  clinicianReportConfigSchema,
  defaultReportLanguage,
} from '@/services/reports/clinician/config';
import { trackEvent } from '@/utils/analytics';

type Step = 1 | 2;

function downloadBlob(args: { blob: Blob; filename: string }) {
  const href = URL.createObjectURL(args.blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = args.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

export function ReportBuilder() {
  const t = useTranslations('ReportBuilder');
  const locale = useLocale();
  const [step, setStep] = useState<Step>(1);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [config, setConfig] = useState<ClinicianReportConfig>(() => clinicianReportConfigSchema.parse({
    template: 'quick',
    rangePreset: 'last90',
    language: defaultReportLanguage(locale),
  }));
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    trackEvent('report_builder_opened');
  }, []);

  const previewUrl = `/api/reports/clinician/preview?config=${encodeURIComponent(JSON.stringify(config))}`;

  const canShareFiles = useMemo(() => {
    if (typeof navigator === 'undefined') {
      return false;
    }
    if (typeof navigator.share !== 'function') {
      return false;
    }
    return typeof (navigator as Navigator & { canShare?: (data: ShareData) => boolean }).canShare === 'function';
  }, []);

  const generatePreview = async () => {
    setError(null);
    setGenerationFailed(false);
    if (!clinicianReportConfigSchema.safeParse(config).success) {
      setError(t('range_invalid'));
      return;
    }
    // A PDF made from earlier settings must not be shared as this one.
    setPdfBlob(null);
    setLoadingPreview(true);
    try {
      const res = await fetch(previewUrl, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Failed to generate preview');
      }
      const html = await res.text();
      setPreviewHtml(html);
      setStep(2);
      trackEvent('report_preview_generated', { template: config.template });
    } catch {
      setError(t('preview_error'));
      trackEvent('report_generation_failed', { errorCode: 'PREVIEW_FAILED' });
    } finally {
      setLoadingPreview(false);
    }
  };

  const exportPdf = async () => {
    setDownloading(true);
    setError(null);
    setGenerationFailed(false);
    try {
      const res = await requestClinicianReportPdf(config);
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload?.error ?? 'PDF_GENERATION_FAILED');
      }
      const blob = await res.blob();
      setPdfBlob(blob);
      const now = DateTime.now().toFormat('yyyy-LL-dd');
      const rangeSuffix = config.rangePreset === 'custom' && config.from && config.to
        ? `${config.from}_${config.to}`
        : config.rangePreset;
      downloadBlob({
        blob,
        filename: `Migraine_Club_Clinician_Report_${now}_${rangeSuffix}.pdf`,
      });
      trackEvent('report_pdf_downloaded', { template: config.template });
    } catch (e) {
      setGenerationFailed(true);
      setError(t('pdf_error'));
      trackEvent('report_generation_failed', {
        errorCode: e instanceof Error ? e.message : 'PDF_FAILED',
      });
    } finally {
      setDownloading(false);
    }
  };

  const sharePdf = async () => {
    if (!pdfBlob || !canShareFiles) {
      return;
    }
    try {
      const file = new File([pdfBlob], 'Migraine_Club_Clinician_Report.pdf', { type: 'application/pdf' });
      const canShare = (navigator as Navigator & { canShare?: (data: ShareData) => boolean }).canShare?.({ files: [file] });
      if (!canShare) {
        return;
      }
      await navigator.share({
        title: t('pdf_share_title'),
        files: [file],
      });
      trackEvent('report_shared');
    } catch {
      trackEvent('report_generation_failed', { errorCode: 'SHARE_FAILED' });
    }
  };

  const copyPreviewLink = async () => {
    try {
      const absoluteUrl = new URL(previewUrl, window.location.origin).toString();
      await navigator.clipboard.writeText(absoluteUrl);
    } catch {
      setError(t('copy_error'));
    }
  };

  const exportHtmlFallback = () => {
    if (!previewHtml) {
      return;
    }
    downloadBlob({
      blob: new Blob([previewHtml], { type: 'text/html' }),
      filename: 'Migraine_Club_Clinician_Report.html',
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="rounded-lg border bg-card p-4">
        <div className="text-lg font-semibold">{t('page_title')}</div>
        <div className="mt-1 text-sm text-muted-foreground">
          {t('page_intro')}
        </div>
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span className={step === 1 ? 'font-semibold' : 'text-muted-foreground'}>{t('step_configure')}</span>
          <span className="text-muted-foreground">-</span>
          <span className={step === 2 ? 'font-semibold' : 'text-muted-foreground'}>{t('step_preview')}</span>
        </div>
      </div>

      {step === 1 && (
        <div className="space-y-4 rounded-lg border bg-card p-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="report-template" className="text-xs text-muted-foreground">{t('template_label')}</label>
              <select
                id="report-template"
                className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-sm"
                value={config.template}
                onChange={(e) => {
                  const template = e.target.value as ClinicianReportConfig['template'];
                  setConfig(prev => ({ ...prev, template }));
                  trackEvent('report_template_selected', { template });
                }}
              >
                <option value="quick">{t('template_quick')}</option>
                <option value="full">{t('template_full')}</option>
                <option value="custom">{t('template_custom')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="report-date-range" className="text-xs text-muted-foreground">{t('range_label')}</label>
              <select
                id="report-date-range"
                className="mt-1 h-11 w-full rounded-md border bg-background px-3 text-sm"
                value={config.rangePreset}
                onChange={(e) => {
                  const rangePreset = e.target.value as ClinicianReportConfig['rangePreset'];
                  setConfig(prev => ({ ...prev, rangePreset }));
                  trackEvent('report_range_selected', { rangePreset });
                }}
              >
                <option value="last30">{t('range_last30')}</option>
                <option value="last90">{t('range_last90')}</option>
                <option value="last180">{t('range_last180')}</option>
                <option value="custom">{t('range_custom')}</option>
              </select>
            </div>
            <ReportLanguageSelect
              label={t('language_label')}
              value={config.language}
              onChange={language => setConfig(prev => ({ ...prev, language }))}
            />
          </div>

          {config.rangePreset === 'custom' && (
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label htmlFor="report-range-from" className="text-xs text-muted-foreground">{t('range_from')}</label>
                <Input
                  id="report-range-from"
                  type="date"
                  value={config.from ?? ''}
                  onChange={e => setConfig(prev => ({ ...prev, from: e.target.value || undefined }))}
                  className="mt-1 h-11"
                />
              </div>
              <div>
                <label htmlFor="report-range-to" className="text-xs text-muted-foreground">{t('range_to')}</label>
                <Input
                  id="report-range-to"
                  type="date"
                  value={config.to ?? ''}
                  onChange={e => setConfig(prev => ({ ...prev, to: e.target.value || undefined }))}
                  className="mt-1 h-11"
                />
              </div>
            </div>
          )}

          {config.template === 'custom' && (
            <div className="rounded-md border p-3">
              <div className="mb-2 text-sm font-medium">{t('sections_title')}</div>
              <div className="grid gap-2 md:grid-cols-2">
                {Object.keys(config.sections).map(key => (
                  <label key={key} className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={config.sections[key as keyof ClinicianReportConfig['sections']]}
                      onChange={e => setConfig(prev => ({
                        ...prev,
                        sections: {
                          ...prev.sections,
                          [key]: e.target.checked,
                        },
                      }))}
                    />
                    {t(`section_${key as keyof ClinicianReportConfig['sections']}`)}
                  </label>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">{error}</div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11" disabled={loadingPreview} onClick={generatePreview}>
              {loadingPreview ? t('preview_loading') : t('preview_button')}
            </Button>
            <Button variant="outline" asChild className="min-h-11">
              <Link href="/dashboard/reports">{t('back')}</Link>
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="rounded-lg border bg-card p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              <Button onClick={exportPdf} disabled={downloading} className="min-h-11">
                {downloading ? t('pdf_loading') : t('pdf_button')}
              </Button>
              {canShareFiles && pdfBlob && (
                <Button variant="outline" onClick={sharePdf} className="min-h-11">
                  {t('share')}
                </Button>
              )}
              {!canShareFiles && (
                <Button variant="outline" onClick={copyPreviewLink} className="min-h-11">
                  {t('copy_link')}
                </Button>
              )}
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => iframeRef.current?.contentWindow?.print()}
              >
                {t('print')}
              </Button>
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
              >
                {t('edit')}
              </Button>
            </div>

            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                {error}
                {generationFailed && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={exportPdf}>
                      {t('retry')}
                    </Button>
                    <Button size="sm" variant="outline" onClick={exportHtmlFallback}>
                      {t('export_html')}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-lg border bg-card p-2">
            <iframe
              ref={iframeRef}
              title={t('preview_title')}
              srcDoc={previewHtml}
              className="h-[70vh] w-full rounded-md border bg-white"
              sandbox="allow-downloads allow-modals allow-same-origin"
            />
          </div>
        </div>
      )}
    </div>
  );
}
