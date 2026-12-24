'use client';

import type { City } from './cities';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Loader2, MapPin, Navigation } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';

import { Input } from '@/components/ui/input';
import { CityPicker } from './CityPicker';

const weatherSettingsSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  locationLabel: z.string().max(200).optional(),
  timezone: z.string().min(1).max(100),
  units: z.enum(['metric', 'imperial']),
});

type WeatherSettingsFormData = z.infer<typeof weatherSettingsSchema>;
type Units = WeatherSettingsFormData['units'];

type Props = {
  onSuccess?: () => void;
};

const UNITS: Units[] = ['metric', 'imperial'];

function browserTimezone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Best-effort "City, CC" for a coordinate. Failing quietly leaves the label
 * empty. A city name does not need the exact position, so the service only
 * gets one rounded to about 1 km (the privacy policy says so).
 */
async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&format=json`);
    if (!res.ok) {
      return '';
    }
    const data = await res.json();
    const city = data.address?.city || data.address?.town || data.address?.village || '';
    const country = data.address?.country_code?.toUpperCase() || '';
    return city ? [city, country].filter(Boolean).join(', ') : country;
  } catch {
    return '';
  }
}

/**
 * Where the user lives, for weather and pressure forecasts. Picking a city,
 * using the current position or switching units saves straight away. Typing
 * coordinates by hand is tucked away for places search does not know.
 */
export function WeatherSettingsForm({ onSuccess }: Props) {
  const t = useTranslations('WeatherSettingsForm');
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState<WeatherSettingsFormData | null>(null);
  const [units, setUnits] = useState<Units>('metric');
  const [saving, setSaving] = useState(false);
  const [geolocating, setGeolocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const form = useForm<WeatherSettingsFormData, any, WeatherSettingsFormData>({
    resolver: zodResolver(weatherSettingsSchema) as any,
    defaultValues: {
      lat: 0,
      lon: 0,
      locationLabel: '',
      timezone: browserTimezone(),
      units: 'metric',
    },
  });

  useEffect(() => {
    async function loadSettings() {
      try {
        const response = await fetch('/api/user/weather-settings');
        if (response.ok) {
          const data = await response.json();
          const loaded: WeatherSettingsFormData = {
            lat: data.lat,
            lon: data.lon,
            locationLabel: data.locationLabel || '',
            timezone: data.timezone || browserTimezone(),
            units: data.units || 'metric',
          };
          setCurrent(loaded);
          setUnits(loaded.units);
          form.reset(loaded);
        }
      } catch {
        // No settings yet: the empty state covers it.
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, [form]);

  useEffect(() => {
    if (!saved) {
      return undefined;
    }
    const timer = setTimeout(setSaved, 3000, false);
    return () => clearTimeout(timer);
  }, [saved]);

  const save = async (data: WeatherSettingsFormData): Promise<boolean> => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch('/api/user/weather-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        // 429 carries a readable reason (daily location changes used up).
        setError(response.status === 429 && body.error ? body.error : t('error_save'));
        return false;
      }
      setCurrent(data);
      setUnits(data.units);
      form.reset(data);
      setSaved(true);
      onSuccess?.();
      return true;
    } catch {
      setError(t('error_save'));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const onPickCity = (city: City) => {
    save({ lat: city.lat, lon: city.lon, locationLabel: city.label, timezone: city.timezone, units });
  };

  const onChangeUnits = (next: Units) => {
    if (next === units) {
      return;
    }
    setUnits(next);
    form.setValue('units', next);
    if (current) {
      save({ ...current, units: next });
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError(t('error_geolocation_unsupported'));
      return;
    }

    setGeolocating(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = round4(position.coords.latitude);
        const lon = round4(position.coords.longitude);
        const locationLabel = await reverseGeocode(position.coords.latitude, position.coords.longitude);
        setGeolocating(false);
        await save({ lat, lon, locationLabel, timezone: browserTimezone(), units });
      },
      (err) => {
        setGeolocating(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setError(t('error_permission_denied'));
            break;
          case err.POSITION_UNAVAILABLE:
            setError(t('error_position_unavailable'));
            break;
          case err.TIMEOUT:
            setError(t('error_timeout'));
            break;
          default:
            setError(t('error_generic'));
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000, // 5 minutes
      },
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const busy = saving || geolocating;
  const placeName = current && (current.locationLabel || `${current.lat}, ${current.lon}`);

  return (
    <div className="space-y-4">
      <section className="mc-card space-y-4" aria-labelledby="city-title" data-testid="location-city">
        <h3 id="city-title" className="text-base font-semibold text-[var(--mc-fg)]">{t('city_title')}</h3>

        <div className="flex items-start gap-3 rounded-2xl bg-[var(--mc-bg-subtle)] p-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--mc-surface)] text-[var(--mc-brand)]">
            <MapPin className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0" data-testid="location-current">
            {current
              ? (
                  <>
                    <p className="truncate font-semibold text-[var(--mc-fg)]">{placeName}</p>
                    <p className="text-sm text-[var(--mc-fg-muted)]">{t('city_timezone', { timezone: current.timezone })}</p>
                  </>
                )
              : (
                  <>
                    <p className="font-semibold text-[var(--mc-fg)]">{t('city_none')}</p>
                    <p className="text-sm text-[var(--mc-fg-muted)]">{t('city_none_detail')}</p>
                  </>
                )}
          </div>
        </div>

        <CityPicker onPick={onPickCity} disabled={busy} />

        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-2xl"
          onClick={handleUseCurrentLocation}
          disabled={busy}
        >
          {geolocating
            ? <Loader2 className="mr-2 size-4 animate-spin" />
            : <Navigation className="mr-2 size-4" />}
          {geolocating ? t('detecting') : t('use_my_location')}
        </Button>

        <div className="empty:hidden" aria-live="polite">
          {saving && <Loader2 className="size-4 animate-spin text-[var(--mc-fg-faint)]" aria-label={t('saving')} />}
          {saved && !saving && (
            <span role="status" className="inline-flex items-center gap-1 text-sm font-medium text-[var(--mc-good-fg)]">
              <Check className="size-4" aria-hidden="true" />
              {t('saved')}
            </span>
          )}
          {error && <p role="alert" className="text-sm text-[var(--mc-bad-fg)]">{error}</p>}
        </div>
      </section>

      <section className="mc-card space-y-3" aria-labelledby="units-title">
        <h3 id="units-title" className="text-base font-semibold text-[var(--mc-fg)]">{t('units_label')}</h3>
        <div role="radiogroup" aria-labelledby="units-title" className="mc-seg-track grid-cols-2 gap-1 rounded-2xl">
          {UNITS.map(u => (
            <button
              key={u}
              type="button"
              role="radio"
              aria-checked={units === u}
              data-active={units === u}
              disabled={saving}
              className="mc-seg-btn min-h-10 rounded-xl px-2 text-[13px] leading-tight data-[active=true]:bg-[var(--mc-surface)] data-[active=true]:shadow-sm"
              onClick={() => onChangeUnits(u)}
            >
              {t(`units_${u}`)}
            </button>
          ))}
        </div>
      </section>

      <details className="mc-card group" data-testid="location-manual">
        <summary className="cursor-pointer list-none text-sm font-semibold text-[var(--mc-fg)] [&::-webkit-details-marker]:hidden">
          {t('manual_title')}
          <span className="block text-sm font-normal text-[var(--mc-fg-muted)]">{t('manual_detail')}</span>
        </summary>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(data => save({ ...data, units }))} className="mt-4 space-y-4">
            <FormField
              control={form.control}
              name="locationLabel"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('location_name_label')}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('location_name_placeholder')} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="lat"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('latitude_label')}</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.0001" min="-90" max="90" placeholder={t('latitude_placeholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="lon"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('longitude_label')}</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.0001" min="-180" max="180" placeholder={t('longitude_placeholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="timezone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('timezone_label')}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('timezone_placeholder')} {...field} />
                  </FormControl>
                  <FormDescription>{t('timezone_description')}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" disabled={saving} className="h-11 w-full rounded-2xl">
              {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t('save_button')}
            </Button>
          </form>
        </Form>
      </details>

      <p className="text-center text-xs text-[var(--mc-fg-faint)]">{t('autosave_hint')}</p>
    </div>
  );
}
