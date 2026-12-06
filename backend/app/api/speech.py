from fastapi import APIRouter
from fastapi.responses import Response

from app.schemas.ocr_schema import ErrorResponse, TTSRequest
from app.services.tts_service import tts_service

router = APIRouter(prefix="/speech", tags=["Speech"])


@router.post(
    "/tts",
    summary="Convert text to speech",
    description="Converts text (English or Khmer) to an MP3 audio clip.",
    response_class=Response,
    responses={
        200: {"content": {"audio/mpeg": {}}, "description": "MP3 audio"},
        400: {"model": ErrorResponse, "description": "Empty text or unsupported language"},
        413: {"model": ErrorResponse, "description": "Text too long"},
        502: {"model": ErrorResponse, "description": "Upstream speech service failed"},
    },
)
def text_to_speech(payload: TTSRequest) -> Response:
    audio = tts_service.synthesize(payload.text, payload.language)
    return Response(
        content=audio,
        media_type="audio/mpeg",
        headers={"Cache-Control": "no-store"},
    )
