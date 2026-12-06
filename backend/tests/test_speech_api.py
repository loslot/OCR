import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from gtts.tts import gTTSError

from app.main import app


class FakeGTTS:
    calls = []

    def __init__(self, text, lang):
        FakeGTTS.calls.append((text, lang))

    def write_to_fp(self, fp):
        fp.write(b"ID3fake-mp3")


class FailingGTTS(FakeGTTS):
    def write_to_fp(self, fp):
        raise gTTSError("network down")


class SpeechAPITests(unittest.TestCase):
    def setUp(self):
        FakeGTTS.calls = []
        self.client = TestClient(app)

    def test_tts_returns_mp3_and_maps_mixed_language_to_khmer(self):
        with patch("app.services.tts_service.gTTS", FakeGTTS):
            response = self.client.post(
                "/api/speech/tts", json={"text": " សួស្តី Hello ", "language": "km+en"}
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers["content-type"], "audio/mpeg")
        self.assertEqual(response.content, b"ID3fake-mp3")
        self.assertEqual(FakeGTTS.calls, [("សួស្តី Hello", "km")])

    def test_tts_rejects_empty_text(self):
        response = self.client.post("/api/speech/tts", json={"text": "   ", "language": "en"})
        self.assertEqual(response.status_code, 400)

    def test_tts_rejects_unsupported_language(self):
        response = self.client.post("/api/speech/tts", json={"text": "hi", "language": "fr"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("Unsupported speech language", response.json()["detail"])

    def test_tts_rejects_too_long_text(self):
        response = self.client.post("/api/speech/tts", json={"text": "a" * 5001, "language": "en"})
        self.assertEqual(response.status_code, 413)

    def test_tts_upstream_failure_returns_502(self):
        with patch("app.services.tts_service.gTTS", FailingGTTS):
            response = self.client.post("/api/speech/tts", json={"text": "hi", "language": "en"})
        self.assertEqual(response.status_code, 502)


if __name__ == "__main__":
    unittest.main()
