from __future__ import annotations

import asyncio
import base64
import json
import os
import re
from typing import AsyncIterator, Optional

import websockets
from sarvamai import AsyncSarvamAI
from sarvamai.core import ApiError

from .base import BaseVoiceProvider
from .free_provider import (
    _INDIC_DIGIT_TRANS,
    compute_pcm_rms,
    detect_language_from_text_and_hint,
    extract_json_object,
    is_noise_hallucination,
    pcm_to_wav_bytes,
)

# Valid bulbul:v4-flash persona IDs (verified against sarvamai==0.1.50)
SARVAM_V4_SPEAKERS: dict[str, str] = {
    "te-IN": "kavitha_te_conversation",
    "ta-IN": "vijay_ta_narration",
    "kn-IN": "chaitra_kn_conversation",
    "bn-IN": "roopa_bn_conversational",
    "mr-IN": "ishita_mr_conversational",
    "hi-IN": "kavya_hi_conversational",
    "en-IN": "sanchita_enhi_companion",
    # Sarvam doesn't support Punjabi/Dogri/Gujarati/Urdu TTS → fallback to Hindi speaker
    "pa-IN": "kavya_hi_conversational",
    "doi-IN": "kavya_hi_conversational",
    "gu-IN": "kavya_hi_conversational",
    "ur-IN": "kavya_hi_conversational",
}

SARVAM_V3_SPEAKERS: dict[str, str] = {
    "te-IN": "kavitha", "ta-IN": "priya", "kn-IN": "shruti",
    "bn-IN": "roopa", "mr-IN": "ishita", "hi-IN": "kavya", "en-IN": "ritu",
    "pa-IN": "kavya", "doi-IN": "kavya", "gu-IN": "kavya", "ur-IN": "kavya",
}


def split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.?!।])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def _sarvam_error_to_message(exc: Exception) -> str:
    """Convert Sarvam SDK exceptions into concise, actionable user messages."""
    exc_type = type(exc).__name__
    raw = str(exc)

    if exc_type in ("ForbiddenError", "UnauthorizedError") or "invalid_api_key_error" in raw:
        return (
            "🔑 Invalid Sarvam API key (HTTP 403). "
            "Update SARVAM_API_KEY in backend/.env — get a key at https://dashboard.sarvam.ai"
        )
    if exc_type == "TooManyRequestsError" or "429" in raw:
        return "⚡ Sarvam rate limit hit. Wait a moment and try again."
    if exc_type in ("ServiceUnavailableError", "BadGatewayError", "GatewayTimeoutError"):
        return "🌐 Sarvam service temporarily unavailable. Try the Free Tier engine instead."
    if "SARVAM_API_KEY" in raw:
        return (
            "🔑 SARVAM_API_KEY not set. Add it to backend/.env or switch to 🆓 Free Tier engine."
        )
    # Truncate verbose SDK dump
    if len(raw) > 160:
        return raw[:157] + "…"
    return raw


class SarvamVoiceProvider(BaseVoiceProvider):
    """Production Sarvam AI pipeline: saaras:v4 STT + sarvam-105b-conversations + bulbul:v4-flash WS TTS."""

    name = "sarvam"
    stt_mode = "cloud"
    tts_mode = "edge"  # Backend WebSocket streaming MP3 via /tts (matches frontend audio pipeline)

    def __init__(self) -> None:
        self.api_key = os.getenv("SARVAM_API_KEY", "").strip()
        if not self.api_key or self.api_key == "your_sarvam_api_key_here":
            raise RuntimeError(
                "🔑 SARVAM_API_KEY is not configured.\n"
                "• Add your key at backend/.env → SARVAM_API_KEY=sk-...\n"
                "• Or switch to 🆓 Free Tier (set VOICE_PROVIDER=free in .env or use the UI toggle)."
            )
        self._client: AsyncSarvamAI | None = None
        self._client_loop: object | None = None
        self.stt_model = os.getenv("SARVAM_STT_MODEL", "saaras:v4").strip() or "saaras:v4"
        self.llm_model = (
            os.getenv("SARVAM_LLM_MODEL", "sarvam-105b-conversations").strip()
            or "sarvam-105b-conversations"
        )
        self.tts_model_name = os.getenv("SARVAM_TTS_MODEL", "bulbul:v4-flash").strip() or "bulbul:v4-flash"
        # Ignore SARVAM_TTS_SPEAKER env if it's the placeholder value "anushka" (v3-only speaker)
        env_speaker = os.getenv("SARVAM_TTS_SPEAKER", "").strip()
        self._custom_speaker = env_speaker if env_speaker and env_speaker != "anushka" else ""

    def _get_client(self) -> AsyncSarvamAI:
        loop = asyncio.get_running_loop()
        if self._client is None or self._client_loop is not loop:
            self._client = AsyncSarvamAI(api_subscription_key=self.api_key)
            self._client_loop = loop
        return self._client

    @property
    def capabilities(self) -> dict:
        return {
            "provider": self.name,
            "stt_mode": self.stt_mode,
            "tts_mode": self.tts_mode,
            "llm": "sarvam-105b-conversations",
            "ready": True,
            "label": "Sarvam Pro",
            "detail": f"STT: saaras:v4 · LLM: sarvam-105b-conversations · TTS: {self.tts_model_name}",
        }

    def _resolve_speaker(self, language_code: str) -> str:
        if self.tts_model_name == "bulbul:v4-flash":
            if self._custom_speaker and "_" in self._custom_speaker:
                return self._custom_speaker
            return SARVAM_V4_SPEAKERS.get(language_code, "sanchita_enhi_companion")
        if self._custom_speaker and "_" not in self._custom_speaker:
            return self._custom_speaker
        return SARVAM_V3_SPEAKERS.get(language_code, "shubh")

    async def transcribe_pcm(
        self,
        pcm_bytes: bytes,
        language_code: str,
        keyterms: Optional[list[str]] = None,
        mode: str = "codemix",
    ) -> str:
        # Require at least ~0.10s audio and above quiet ambient floor
        if len(pcm_bytes) < 3200 or compute_pcm_rms(pcm_bytes) < 45:
            return ""

        wav_bytes = pcm_to_wav_bytes(pcm_bytes, sample_rate=16000)
        clean_terms: Optional[list[str]] = None
        if keyterms and self.stt_model == "saaras:v4":
            clean_terms = [t.strip()[:64] for t in keyterms if t and t.strip()][:25] or None

        kwargs: dict = {
            "file": ("audio.wav", wav_bytes, "audio/wav"),
            "model": self.stt_model,
            "mode": mode,
            "language_code": language_code,
        }
        if clean_terms:
            kwargs["keyterms"] = clean_terms
        try:
            response = await self._get_client().speech_to_text.transcribe(**kwargs)
            text = (getattr(response, "transcript", "") or "").strip()
            if is_noise_hallucination(text):
                return ""
            return text
        except ApiError as e:
            raise RuntimeError(_sarvam_error_to_message(e)) from e

    async def transcribe_auto(
        self,
        pcm_bytes: bytes,
        keyterms: Optional[list[str]] = None,
    ) -> tuple[str, str]:
        """Auto-detect spoken language using Sarvam saaras:v4 language_code='unknown'."""
        if len(pcm_bytes) < 3200 or compute_pcm_rms(pcm_bytes) < 45:
            return "", ""

        wav_bytes = pcm_to_wav_bytes(pcm_bytes, sample_rate=16000)
        clean_terms: Optional[list[str]] = None
        if keyterms and self.stt_model == "saaras:v4":
            clean_terms = [t.strip()[:64] for t in keyterms if t and t.strip()][:25] or None

        kwargs: dict = {
            "file": ("audio.wav", wav_bytes, "audio/wav"),
            "model": self.stt_model,
            "mode": "codemix",
            "language_code": "unknown",
        }
        if clean_terms:
            kwargs["keyterms"] = clean_terms
        try:
            response = await self._get_client().speech_to_text.transcribe(**kwargs)
            text = (getattr(response, "transcript", "") or "").strip()
            if is_noise_hallucination(text):
                return "", ""
            raw_lang = (getattr(response, "language_code", "") or "").strip()
            detected = detect_language_from_text_and_hint(text, raw_lang)
            return text, detected
        except ApiError as e:
            raise RuntimeError(_sarvam_error_to_message(e)) from e

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.25,
    ) -> dict:
        try:
            resp = await self._get_client().chat.completions(
                model=self.llm_model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=temperature,
                response_format={"type": "json_object"},
            )
            content = ""
            if getattr(resp, "choices", None):
                content = resp.choices[0].message.content or "{}"
            return extract_json_object(content)
        except ApiError as e:
            raise RuntimeError(_sarvam_error_to_message(e)) from e

    async def stream_tts(
        self,
        text: str,
        language_code: str,
        speaker: Optional[str] = None,
    ) -> AsyncIterator[bytes]:
        cleaned = text.strip().translate(_INDIC_DIGIT_TRANS)
        cleaned = re.sub(r"[*_`#]+", "", cleaned).strip()
        if not cleaned:
            return

        # bulbul:v4-flash uses Hindi fallback locale for Dogri / Urdu
        tts_lang = "hi-IN" if language_code in ("doi-IN", "ur-IN") else language_code
        resolved_speaker = self._resolve_speaker(tts_lang)
        ws_url = (
            f"wss://api.sarvam.ai/text-to-speech/ws"
            f"?model={self.tts_model_name}&send_completion_event=true"
        )
        headers = {"Api-Subscription-Key": self.api_key}

        try:
            ws = await websockets.connect(ws_url, additional_headers=headers, open_timeout=10.0)
        except Exception as e:
            raise RuntimeError(f"Sarvam TTS WebSocket connect failed: {e}") from e

        try:
            config_msg = {
                "type": "config",
                "data": {
                    "language_code": tts_lang,
                    "speaker": resolved_speaker,
                    "pitch": 0.0,
                    "pace": 1.15,
                    "loudness": 1.1,
                    "speech_sample_rate": 22050,
                    "enable_preprocessing": True,
                    "output_audio_codec": "mp3",
                    "output_audio_bitrate": "128k",
                    "min_buffer_size": 30,
                    "max_chunk_length": 150,
                },
            }
            await ws.send(json.dumps(config_msg))

            sentences = split_sentences(cleaned) or [cleaned]
            for clause in sentences:
                await ws.send(json.dumps({"type": "text", "data": {"text": clause}}))
            await ws.send(json.dumps({"type": "flush"}))

            while True:
                raw = await ws.recv()
                msg = json.loads(raw) if isinstance(raw, str) else {}
                msg_type = msg.get("type")
                if msg_type == "audio":
                    b64 = msg.get("data", {}).get("audio")
                    if b64:
                        yield base64.b64decode(b64)
                elif msg_type == "event":
                    if msg.get("data", {}).get("event_type") == "final":
                        break
                elif msg_type == "error":
                    err_msg = msg.get("data", {}).get("message") or str(msg)
                    raise RuntimeError(f"Sarvam TTS error: {err_msg}")
        except asyncio.CancelledError:
            raise
        except ApiError as e:
            raise RuntimeError(_sarvam_error_to_message(e)) from e
        finally:
            try:
                await ws.close()
            except Exception:
                pass
