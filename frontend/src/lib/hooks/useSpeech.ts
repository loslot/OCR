"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api/config";

/** BCP-47 locale used by browser speech APIs for each OCR language code. */
export function toSpeechLocale(language: string): string {
  const lang = language.toLowerCase();
  return lang === "km" || lang === "km+en" ? "km-KH" : "en-US";
}

/* ------------------------------------------------------------------ */
/* Text to speech: backend /api/speech/tts (gTTS, supports Khmer),     */
/* falling back to the browser's speechSynthesis if the backend fails. */
/* ------------------------------------------------------------------ */

export class SpeechRequestError extends Error {
  /** True for client errors (empty / too long / bad language) that a fallback can't fix. */
  fatal: boolean;
  constructor(message: string, fatal: boolean) {
    super(message);
    this.fatal = fatal;
  }
}

/** Requests MP3 audio for `text` from the backend (/api/speech/tts). */
export async function fetchSpeechAudio(
  text: string,
  language: string,
  signal?: AbortSignal
): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.TTS}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language }),
    signal,
  });
  if (!res.ok) {
    let detail = `Speech request failed (${res.status}).`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      /* non-JSON body */
    }
    throw new SpeechRequestError(detail, res.status >= 400 && res.status < 500);
  }
  return res.blob();
}

export type TTSState = "idle" | "loading" | "playing";

export function useTextToSpeech() {
  const [state, setState] = useState<TTSState>("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cleanup = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stop = useCallback(() => {
    cleanup();
    setState("idle");
  }, [cleanup]);

  useEffect(() => cleanup, [cleanup]);

  const speakWithBrowser = useCallback((text: string, language: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      throw new Error("Text-to-speech is not supported in this browser.");
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = toSpeechLocale(language);
    utterance.onend = () => setState("idle");
    utterance.onerror = () => setState("idle");
    window.speechSynthesis.speak(utterance);
    setState("playing");
  }, []);

  const speak = useCallback(
    async (text: string, language: string) => {
      const trimmed = text.trim();
      if (!trimmed) throw new Error("There is no text to read.");
      cleanup();
      setState("loading");

      const controller = new AbortController();
      abortRef.current = controller;
      // Allow time for a sleeping Render instance to wake up.
      const timeout = setTimeout(() => controller.abort(), 60000);

      try {
        const blob = await fetchSpeechAudio(trimmed, language, controller.signal);
        if (abortRef.current !== controller) return; // stopped meanwhile

        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => stop();
        audio.onerror = () => stop();
        await audio.play();
        setState("playing");
      } catch (err) {
        if (abortRef.current !== controller) return; // user pressed stop
        if ((err as { fatal?: boolean }).fatal) {
          setState("idle");
          throw err;
        }
        // Network/server failure: fall back to the browser voice.
        try {
          speakWithBrowser(trimmed, language);
        } catch {
          setState("idle");
          throw err;
        }
      } finally {
        clearTimeout(timeout);
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [cleanup, speakWithBrowser, stop]
  );

  return { state, speak, stop };
}

/* ------------------------------------------------------------------ */
/* Speech to text: browser Web Speech API (Chrome, Edge, Safari).     */
/* ------------------------------------------------------------------ */

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const STT_ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Microphone access was denied. Allow it in your browser settings.",
  "service-not-allowed": "Microphone access was denied. Allow it in your browser settings.",
  "no-speech": "No speech was detected. Please try again.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition needs an internet connection.",
  "language-not-supported": "This language is not supported for dictation in your browser.",
};

export function useSpeechToText(options: {
  onFinalTranscript: (text: string) => void;
  onError?: (message: string) => void;
}) {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interim, setInterim] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
    setIsSupported(getRecognitionCtor() !== null);
    return () => recRef.current?.abort();
  }, []);

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = useCallback((language: string) => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      optsRef.current.onError?.("Speech-to-text is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    recRef.current?.abort();

    const rec = new Ctor();
    rec.lang = toSpeechLocale(language);
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (e) => {
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const transcript = r[0].transcript;
        if (r.isFinal) {
          if (transcript.trim()) optsRef.current.onFinalTranscript(transcript.trim());
        } else {
          interimText += transcript;
        }
      }
      setInterim(interimText);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      optsRef.current.onError?.(STT_ERROR_MESSAGES[e.error] || `Speech recognition error: ${e.error}`);
    };
    rec.onend = () => {
      if (recRef.current === rec) recRef.current = null;
      setIsListening(false);
      setInterim("");
    };

    recRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      recRef.current = null;
      optsRef.current.onError?.("Could not start the microphone.");
    }
  }, []);

  return { isSupported, isListening, interim, start, stop };
}
