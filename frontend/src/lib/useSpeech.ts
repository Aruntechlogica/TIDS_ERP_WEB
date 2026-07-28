// Speech-to-text for the chat composer, using the browser's Web Speech API.
//
// NOTE ON PRIVACY: this is the BROWSER's recogniser, not your server. Chrome and
// Edge stream the audio to a cloud service to transcribe it. The ERP data in the
// answer still never leaves the machine, but the spoken words do. Firefox has no
// implementation at all, so `supported` is false there and the mic is hidden.
import { useCallback, useEffect, useRef, useState } from 'react';

// Minimal shape of the vendor-prefixed API — it is not in the DOM typings.
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
}

type Ctor = new () => SpeechRecognitionLike;

function ctor(): Ctor | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export interface Speech {
  supported: boolean;
  listening: boolean;
  error: string | null;
  start(): void;
  stop(): void;
}

/**
 * @param onText called with the final transcript when the user stops speaking
 * @param onInterim called as words arrive, so the input can show them live
 */
export function useSpeech(
  onText: (text: string) => void,
  onInterim?: (text: string) => void,
  lang = 'en-US',
): Speech {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  // Keep the callbacks in refs so restarting recognition does not need new handlers.
  const onTextRef = useRef(onText);
  const onInterimRef = useRef(onInterim);
  useEffect(() => { onTextRef.current = onText; }, [onText]);
  useEffect(() => { onInterimRef.current = onInterim; }, [onInterim]);

  const supported = !!ctor();

  const stop = useCallback(() => {
    recRef.current?.stop();
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const C = ctor();
    if (!C) { setError('This browser cannot do speech recognition. Try Chrome or Edge.'); return; }

    // A previous session may still be closing; drop it before starting a new one.
    recRef.current?.abort();

    const rec = new C();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (e: any) => {
      let finalText = '';
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (interim && onInterimRef.current) onInterimRef.current(interim);
      if (finalText.trim()) onTextRef.current(finalText.trim());
    };

    rec.onerror = (e: any) => {
      // "aborted" is what we get when the user stops it themselves — not an error.
      if (e?.error === 'aborted') return;
      setError(
        e?.error === 'not-allowed'
          ? 'Microphone permission was denied.'
          : e?.error === 'no-speech'
          ? "I didn't catch that — try again."
          : `Speech recognition failed (${e?.error ?? 'unknown'}).`,
      );
      setListening(false);
    };

    rec.onend = () => setListening(false);

    recRef.current = rec;
    setError(null);
    try {
      rec.start();
      setListening(true);
    } catch {
      // start() throws if called while already running; ignore.
    }
  }, [lang]);

  // Stop the microphone if the component goes away mid-utterance.
  useEffect(() => () => recRef.current?.abort(), []);

  return { supported, listening, error, start, stop };
}
