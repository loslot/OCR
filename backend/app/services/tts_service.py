import io
import logging

from fastapi import HTTPException, status
from gtts import gTTS
from gtts.tts import gTTSError

logger = logging.getLogger("quickocr.tts")

# Map OCR language codes to gTTS language codes. Mixed text is read with the
# Khmer voice, which also pronounces Latin characters reasonably.
TTS_LANGUAGE_MAP = {
    "en": "en",
    "km": "km",
    "km+en": "km",
}

MAX_TTS_CHARS = 5000


class TTSService:
    """Lightweight text-to-speech using Google's TTS endpoint via gTTS.

    No model runs locally, so memory/CPU usage stays well within Render's free tier.
    """

    def synthesize(self, text: str, language: str) -> bytes:
        cleaned = (text or "").strip()
        if not cleaned:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Text is empty. Provide some text to convert to speech.",
            )
        if len(cleaned) > MAX_TTS_CHARS:
            raise HTTPException(
                status_code=413,
                detail=f"Text exceeds the {MAX_TTS_CHARS} character limit for speech synthesis.",
            )

        lang_key = (language or "en").strip().lower()
        tts_lang = TTS_LANGUAGE_MAP.get(lang_key)
        if tts_lang is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported speech language '{language}'. Use one of: {', '.join(TTS_LANGUAGE_MAP)}.",
            )

        buffer = io.BytesIO()
        try:
            gTTS(text=cleaned, lang=tts_lang).write_to_fp(buffer)
        except (gTTSError, AssertionError) as exc:
            logger.warning("TTS synthesis failed: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Speech service is temporarily unavailable. Please try again.",
            ) from exc
        return buffer.getvalue()


tts_service = TTSService()
