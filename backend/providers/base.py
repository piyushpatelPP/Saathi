from __future__ import annotations

from abc import ABC, abstractmethod
from typing import AsyncIterator, Optional


class BaseVoiceProvider(ABC):
    """Abstract voice + reasoning provider for SaathiVoice."""

    name: str = "base"
    stt_mode: str = "cloud"   # "cloud" (backend transcribes) | "browser" (frontend Web Speech API)
    tts_mode: str = "edge"    # "edge" (edge-tts via backend) | "browser" (frontend speechSynthesis)

    @property
    def capabilities(self) -> dict:
        return {
            "provider": self.name,
            "stt_mode": self.stt_mode,
            "tts_mode": self.tts_mode,
            "ready": True,
        }

    @abstractmethod
    async def transcribe_pcm(
        self,
        pcm_bytes: bytes,
        language_code: str,
        keyterms: Optional[list[str]] = None,
        mode: str = "codemix",
    ) -> str:
        """Transcribe 16kHz 16-bit mono PCM audio into text.
        Returns empty string when stt_mode=='browser' (frontend handles capture)."""
        ...

    async def transcribe_auto(
        self,
        pcm_bytes: bytes,
        keyterms: Optional[list[str]] = None,
    ) -> tuple[str, str]:
        """Auto-detect spoken language (te-IN/hi-IN/ta-IN/kn-IN/en-IN) and transcribe PCM audio.
        Returns (transcript_text, detected_language_code)."""
        text = await self.transcribe_pcm(pcm_bytes, "en-IN", keyterms=keyterms, mode="codemix")
        return text, ""

    @abstractmethod
    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.25,
    ) -> dict:
        """Run LLM reasoning and parse structured JSON response."""
        ...

    @abstractmethod
    async def stream_tts(
        self,
        text: str,
        language_code: str,
        speaker: Optional[str] = None,
    ) -> AsyncIterator[bytes]:
        """Yield encoded audio chunks (MP3) for low-latency playback."""
        ...
