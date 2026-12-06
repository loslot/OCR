"use client";

import { useState } from "react";
import {
  Mic,
  MicOff,
  Copy,
  Check,
  Download,
  Trash2,
  Volume2,
  Square,
  Loader2,
  AlertCircle,
  AudioLines,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useSpeechToText, useTextToSpeech } from "@/lib/hooks/useSpeech";
import { cn, countWords, downloadTextFile } from "@/lib/utils";
import { toast } from "sonner";

type SpeechLang = "en" | "km";

const LANGUAGES: { value: SpeechLang; label: string }[] = [
  { value: "en", label: "ENGLISH" },
  { value: "km", label: "KHMER (ខ្មែរ)" },
];

export default function SpeechToTextPage() {
  const [language, setLanguage] = useState<SpeechLang>("en");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  const tts = useTextToSpeech();
  const stt = useSpeechToText({
    onFinalTranscript: (spoken) =>
      setText((prev) => {
        const sep = prev && !/\s$/.test(prev) ? " " : "";
        return prev + sep + spoken;
      }),
    onError: (message) => toast.error(message),
  });

  const handleMic = () => {
    if (stt.isListening) {
      stt.stop();
    } else {
      tts.stop();
      stt.start(language);
    }
  };

  const handleLanguage = (lang: SpeechLang) => {
    if (stt.isListening) stt.stop();
    setLanguage(lang);
  };

  const handleCopy = () => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success("Text copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!text) return;
    downloadTextFile("speech_transcript", text);
    toast.success("Downloaded TXT file.");
  };

  const handleListen = async () => {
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

  const toolButton =
    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium text-[#F5F7F5] bg-[#0D1210] border border-[#1A2720] hover:border-[#39FF14]/40 hover:text-[#39FF14] transition-all disabled:opacity-40 disabled:pointer-events-none";

  return (
    <DashboardLayout>
      {/* Page Title */}
      <div className="mb-6">
        <h1 className="font-mono text-2xl sm:text-3xl font-bold text-[#F5F7F5] tracking-tight">
          SPEECH TO TEXT // VOICE CAPTURE
        </h1>
        <p className="mt-1 text-sm text-[#8B9690] font-sans">
          Speak in English or Khmer and your words are transcribed live. Edit, copy, download, or listen back.
        </p>
      </div>

      {!stt.isSupported && (
        <div className="mb-6 p-4 rounded-xl bg-[#FFB020]/10 border border-[#FFB020]/40 text-[#FFB020] text-xs font-mono flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            Speech recognition is not supported in this browser. Please use Google Chrome, Microsoft Edge, or Safari.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Left: Microphone control */}
        <div className="flex flex-col items-center justify-center gap-6 p-6 rounded-2xl bg-[#111816]/90 border border-[#1A2720] backdrop-blur-md min-h-[360px]">
          <div className="w-full">
            <div className="text-[10px] font-mono uppercase tracking-widest text-[#8B9690] mb-2">
              RECOGNITION LANGUAGE
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  onClick={() => handleLanguage(l.value)}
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
            onClick={handleMic}
            disabled={!stt.isSupported}
            aria-pressed={stt.isListening}
            title={stt.isListening ? "Stop recording" : "Start recording"}
            className={cn(
              "relative w-32 h-32 rounded-full flex items-center justify-center border-2 transition-all disabled:opacity-40 disabled:pointer-events-none",
              stt.isListening
                ? "bg-[#FF4D4D]/15 border-[#FF4D4D] text-[#FF4D4D] shadow-[0_0_40px_rgba(255,77,77,0.35)]"
                : "bg-[#0D1210] border-[#39FF14]/60 text-[#39FF14] hover:bg-[#39FF14]/10 shadow-[0_0_30px_rgba(57,255,20,0.2)]"
            )}
          >
            {stt.isListening && (
              <span className="absolute inset-0 rounded-full border-2 border-[#FF4D4D] animate-ping opacity-40" />
            )}
            {stt.isListening ? <MicOff className="w-12 h-12" /> : <Mic className="w-12 h-12" />}
          </button>

          <div className="text-center">
            <div
              className={cn(
                "font-mono text-sm font-semibold",
                stt.isListening ? "text-[#FF4D4D]" : "text-[#F5F7F5]"
              )}
            >
              {stt.isListening ? "LISTENING… TAP TO STOP" : "TAP TO START SPEAKING"}
            </div>
            <div className="mt-1 text-[11px] font-mono text-[#8B9690]">
              Microphone access required • internet connection needed
            </div>
          </div>
        </div>

        {/* Right: Transcript */}
        <div className="lg:col-span-2 flex flex-col p-5 rounded-2xl bg-[#111816]/90 border border-[#1A2720] backdrop-blur-md min-h-[360px]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1A2720]">
            <span className="flex items-center gap-1.5 text-xs font-mono text-[#8B9690]">
              <AudioLines className="w-3.5 h-3.5 text-[#39FF14]" />
              TRANSCRIPT (EDITABLE) • {countWords(text)} words • {text.length} chars
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleListen}
                disabled={!text.trim() && tts.state === "idle"}
                className={toolButton}
                title={tts.state === "idle" ? "Read text aloud" : "Stop reading"}
              >
                {tts.state === "loading" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : tts.state === "playing" ? (
                  <Square className="w-3.5 h-3.5 text-[#39FF14]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>{tts.state === "playing" ? "STOP" : tts.state === "loading" ? "LOADING" : "LISTEN"}</span>
              </button>
              <button onClick={handleCopy} disabled={!text} className={toolButton} title="Copy text">
                {copied ? <Check className="w-3.5 h-3.5 text-[#39FF14]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "COPIED" : "COPY"}</span>
              </button>
              <button
                onClick={() => setText("")}
                disabled={!text}
                className={toolButton}
                title="Clear transcript"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>CLEAR</span>
              </button>
              <button
                onClick={handleDownload}
                disabled={!text}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium text-[#080B0A] bg-[#39FF14] hover:bg-[#00E676] transition-all shadow-[0_0_15px_rgba(57,255,20,0.25)] disabled:opacity-40 disabled:pointer-events-none"
                title="Download TXT"
              >
                <Download className="w-3.5 h-3.5" />
                <span>DOWNLOAD TXT</span>
              </button>
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Your speech will appear here… You can also type or paste text and press LISTEN."
            rows={12}
            className="mt-4 w-full flex-1 p-4 rounded-xl bg-[#080B0A] border border-[#1A2720] focus:border-[#39FF14]/50 focus:ring-1 focus:ring-[#39FF14]/40 text-[#F5F7F5] font-mono text-sm leading-relaxed resize-none outline-none transition-all"
          />

          {stt.isListening && (
            <div className="mt-3 px-3 py-2 rounded-lg bg-[#0D1210] border border-[#FF4D4D]/30 text-xs font-mono text-[#8B9690] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#FF4D4D] animate-pulse shrink-0" />
              <span className="truncate">{stt.interim || "Listening…"}</span>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
