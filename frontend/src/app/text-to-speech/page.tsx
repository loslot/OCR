"use client";

import { useState } from "react";
import {
  Volume2,
  Square,
  Loader2,
  Download,
  Trash2,
  ClipboardPaste,
  AudioLines,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { fetchSpeechAudio, useTextToSpeech } from "@/lib/hooks/useSpeech";
import { cn, countWords } from "@/lib/utils";
import { toast } from "sonner";

type SpeechLang = "en" | "km";

const LANGUAGES: { value: SpeechLang; label: string }[] = [
  { value: "en", label: "ENGLISH" },
  { value: "km", label: "KHMER (ខ្មែរ)" },
];

const MAX_CHARS = 5000;

export default function TextToSpeechPage() {
  const [language, setLanguage] = useState<SpeechLang>("en");
  const [text, setText] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
  const tts = useTextToSpeech();

  const tooLong = text.length > MAX_CHARS;
  const canSpeak = text.trim().length > 0 && !tooLong;

  const handleSpeak = async () => {
    if (tts.state !== "idle") {
      tts.stop();
      return;
    }
    try {
      await tts.speak(text, language);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read the text aloud.");
    }
  };

  const handleDownload = async () => {
    if (!canSpeak) return;
    setIsDownloading(true);
    try {
      const blob = await fetchSpeechAudio(text.trim(), language);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "quickocr_speech.mp3";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Downloaded MP3 file.");
    } catch (err) {
      const message =
        err instanceof TypeError
          ? "Network connection failed. If the backend was sleeping, wait ~45 seconds and retry."
          : err instanceof Error
          ? err.message
          : "Could not generate audio.";
      toast.error(message);
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePaste = async () => {
    try {
      const pasted = await navigator.clipboard.readText();
      if (pasted) setText((prev) => (prev ? `${prev}\n${pasted}` : pasted));
    } catch {
      toast.error("Clipboard access was blocked. Paste with Ctrl+V instead.");
    }
  };

  const toolButton =
    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium text-[#F5F7F5] bg-[#0D1210] border border-[#1A2720] hover:border-[#39FF14]/40 hover:text-[#39FF14] transition-all disabled:opacity-40 disabled:pointer-events-none";

  return (
    <DashboardLayout>
      {/* Page Title */}
      <div className="mb-6">
        <h1 className="font-mono text-2xl sm:text-3xl font-bold text-[#F5F7F5] tracking-tight">
          TEXT TO SPEECH // VOICE SYNTHESIS
        </h1>
        <p className="mt-1 text-sm text-[#8B9690] font-sans">
          Type or paste English or Khmer text, then listen to it or download it as an MP3.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Left: Text input */}
        <div className="lg:col-span-2 flex flex-col p-5 rounded-2xl bg-[#111816]/90 border border-[#1A2720] backdrop-blur-md min-h-[360px]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1A2720]">
            <span className="flex items-center gap-1.5 text-xs font-mono text-[#8B9690]">
              <AudioLines className="w-3.5 h-3.5 text-[#39FF14]" />
              INPUT TEXT • {countWords(text)} words •{" "}
              <span className={tooLong ? "text-[#FF4D4D]" : undefined}>
                {text.length}/{MAX_CHARS} chars
              </span>
            </span>
            <div className="flex items-center gap-2">
              <button onClick={handlePaste} className={toolButton} title="Paste from clipboard">
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>PASTE</span>
              </button>
              <button
                onClick={() => {
                  tts.stop();
                  setText("");
                }}
                disabled={!text}
                className={toolButton}
                title="Clear text"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>CLEAR</span>
              </button>
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type or paste the text you want to hear…"
            rows={12}
            className="mt-4 w-full flex-1 p-4 rounded-xl bg-[#080B0A] border border-[#1A2720] focus:border-[#39FF14]/50 focus:ring-1 focus:ring-[#39FF14]/40 text-[#F5F7F5] font-mono text-sm leading-relaxed resize-none outline-none transition-all"
          />
          {tooLong && (
            <p className="mt-2 text-xs font-mono text-[#FF4D4D]">
              Text is longer than {MAX_CHARS} characters. Please shorten it.
            </p>
          )}
        </div>

        {/* Right: Voice controls */}
        <div className="flex flex-col items-center justify-center gap-6 p-6 rounded-2xl bg-[#111816]/90 border border-[#1A2720] backdrop-blur-md min-h-[360px]">
          <div className="w-full">
            <div className="text-[10px] font-mono uppercase tracking-widest text-[#8B9690] mb-2">
              VOICE LANGUAGE
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  onClick={() => {
                    tts.stop();
                    setLanguage(l.value);
                  }}
                  className={cn(
                    "py-2 rounded-lg text-xs font-mono border transition-all",
                    language === l.value
                      ? "bg-[#39FF14]/10 text-[#39FF14] border-[#39FF14]/40"
                      : "bg-[#0D1210] text-[#8B9690] border-[#1A2720] hover:text-[#F5F7F5]"
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSpeak}
            disabled={!canSpeak && tts.state === "idle"}
            aria-pressed={tts.state !== "idle"}
            title={tts.state === "idle" ? "Play speech" : "Stop"}
            className={cn(
              "relative w-32 h-32 rounded-full flex items-center justify-center border-2 transition-all disabled:opacity-40 disabled:pointer-events-none",
              tts.state === "playing"
                ? "bg-[#39FF14]/15 border-[#39FF14] text-[#39FF14] shadow-[0_0_40px_rgba(57,255,20,0.35)]"
                : "bg-[#0D1210] border-[#39FF14]/60 text-[#39FF14] hover:bg-[#39FF14]/10 shadow-[0_0_30px_rgba(57,255,20,0.2)]"
            )}
          >
            {tts.state === "playing" && (
              <span className="absolute inset-0 rounded-full border-2 border-[#39FF14] animate-ping opacity-40" />
            )}
            {tts.state === "loading" ? (
              <Loader2 className="w-12 h-12 animate-spin" />
            ) : tts.state === "playing" ? (
              <Square className="w-10 h-10 fill-current" />
            ) : (
              <Volume2 className="w-12 h-12" />
            )}
          </button>

          <div className="text-center">
            <div className="font-mono text-sm font-semibold text-[#F5F7F5]">
              {tts.state === "loading"
                ? "GENERATING AUDIO…"
                : tts.state === "playing"
                ? "PLAYING… TAP TO STOP"
                : "TAP TO LISTEN"}
            </div>
            <div className="mt-1 text-[11px] font-mono text-[#8B9690]">
              First request may take ~45s while the backend wakes up
            </div>
          </div>

          <button
            onClick={handleDownload}
            disabled={!canSpeak || isDownloading}
            className="w-full py-3 rounded-xl font-mono text-xs font-semibold text-[#080B0A] bg-[#39FF14] hover:bg-[#00E676] shadow-[0_0_15px_rgba(57,255,20,0.25)] flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:pointer-events-none"
          >
            {isDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isDownloading ? "GENERATING MP3…" : "DOWNLOAD MP3"}</span>
          </button>
        </div>
      </div>
    </DashboardLayout>
  );
}
