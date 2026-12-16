/** Browser speech recognition, when the browser has it (Chrome, Safari, Edge; not Firefox). */

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

type RecognitionCtor = new () => Recognition;

const SPEECH_LANG: Record<string, string> = {
  en: 'en-US',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
  pl: 'pl-PL',
  pt: 'pt-PT',
  uk: 'uk-UA',
};

export function speechRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Starts listening; calls onText with the full transcript so far and onEnd when it stops. */
export function listen(locale: string, onText: (text: string) => void, onEnd: (error?: string) => void): (() => void) | null {
  const Ctor = speechRecognitionCtor();
  if (!Ctor) {
    return null;
  }
  const r = new Ctor();
  r.lang = SPEECH_LANG[locale] ?? 'en-US';
  r.interimResults = true;
  r.continuous = false;
  r.onresult = (e) => {
    const text = Array.from(e.results).map(res => res[0]?.transcript ?? '').join(' ');
    onText(text.trim());
  };
  r.onerror = e => onEnd(e.error);
  r.onend = () => onEnd();
  r.start();
  return () => r.stop();
}
