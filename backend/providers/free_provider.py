from __future__ import annotations

import array
import asyncio
import base64
import io
import json
import logging
import math
import os
import re
import time
import wave
from typing import AsyncIterator, Optional

import edge_tts
import httpx

from .base import BaseVoiceProvider

logger = logging.getLogger("saathi.free_provider")

# ── Edge-TTS voice map (verified against Microsoft Edge-TTS catalog) ───────────
EDGE_VOICES: dict[str, list[str]] = {
    "te-IN": ["te-IN-MohanNeural", "te-IN-ShrutiNeural"],
    "ta-IN": ["ta-IN-ValluvarNeural", "ta-IN-PallaviNeural"],
    "kn-IN": ["kn-IN-GaganNeural", "kn-IN-SapnaNeural"],
    "bn-IN": ["bn-IN-BashkarNeural", "bn-IN-TanishaaNeural"],
    "mr-IN": ["mr-IN-ManoharNeural", "mr-IN-AarohiNeural"],
    "hi-IN": ["hi-IN-MadhurNeural", "hi-IN-SwaraNeural"],
    "en-IN": ["en-IN-PrabhatNeural", "en-IN-NeerjaNeural"],
    # Punjabi: Edge-TTS has no pa-IN voices → use Hindi neural (closest acoustic match)
    "pa-IN": ["hi-IN-MadhurNeural", "hi-IN-SwaraNeural"],
    # Dogri: Edge-TTS has no doi-IN voices → use Hindi neural (Dogri is closely related)
    "doi-IN": ["hi-IN-MadhurNeural", "hi-IN-SwaraNeural"],
    # Gujarati: verified voices exist
    "gu-IN": ["gu-IN-NiranjanNeural", "gu-IN-DhwaniNeural"],
    # Urdu: verified voices exist
    "ur-IN": ["ur-IN-SalmanNeural", "ur-IN-GulNeural"],
}

WHISPER_LANG_MAP: dict[str, str] = {
    "en-IN": "en", "hi-IN": "hi", "te-IN": "te",
    "ta-IN": "ta", "kn-IN": "kn", "bn-IN": "bn", "mr-IN": "mr",
    # Punjabi: Whisper supports 'pa' (Punjabi) reasonably well
    "pa-IN": "pa",
    # Dogri: not in Whisper's supported language list → fall back to Hindi STT
    "doi-IN": "hi",
    # Gujarati and Urdu supported by Whisper
    "gu-IN": "gu",
    "ur-IN": "ur",
}

GROQ_FALLBACK_LLMS = [
    "openai/gpt-oss-120b",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-20b",
]

GEMINI_FALLBACK_LLMS = [
    "gemini-3-flash-preview",
    "gemini-3.1-flash-lite-preview",
    "gemini-flash-latest",
]

# Common Whisper noise/silence hallucinations in crowded rooms
_WHISPER_NOISE_PHRASES = {
    "...", ".", "..", "you", "you.", "thank you", "thank you.", "thanks.", "okay.",
    "thank you so much.", "thanks for watching", "thanks for watching.",
    "bye.", "bye-bye.", "mbc", "amara.org", "subtitles by", "sous-titres",
    "[silence]", "(silence)", "[blank_audio]", "blank_audio",
    "।", "॥", "hmm.", "hmm",
    "धन्यवाद", "धन्यवाद।", "शुक्रिया", "शुक्रिया।", "सब्सक्राइब", "सब्सक्राइब करें",
    "ధన్యవాదాలు", "నమస్కారం", "நன்றி", "வணக்கம்", "ಧನ್ಯವಾದಗಳು", "ধন্যবাদ", "आभार",
    "شکریہ", "ਧੰਨਵਾਦ",
}

# Indic native digits → ASCII 0-9 (prevents Edge-TTS crashes on Gujarati/Gurmukhi digits)
_INDIC_DIGIT_TRANS = str.maketrans(
    "०१२३४५६७८९"  # Devanagari
    "੦੧੨੩੪੫੬੭੮੯"  # Gurmukhi
    "૦૧૨૩૪૫૬૭૮૯"  # Gujarati
    "০১২৩৪৫৬৭৮৯"  # Bengali
    "౦౧౨౩౪౫౬౭౮౯"  # Telugu
    "೦೧೨೩೪೫೬೭೮೯"  # Kannada
    "௦௧௨௩௪௫௬௭௮௯"  # Tamil
    "۰۱۲۳۴۵۶۷۸۹", # Urdu/Arabic-Indic
    "0123456789" * 8,
)

# Direct Gurmukhi (U+0A00..0A7F) → Devanagari phonetic mapping for Edge-TTS Hindi voice
_GURMUKHI_MAP: dict[str, str] = {
    "\u0a01": "ँ", "\u0a02": "ं", "\u0a03": "ः",
    "\u0a05": "अ", "\u0a06": "आ", "\u0a07": "इ", "\u0a08": "ई", "\u0a09": "उ", "\u0a0a": "ऊ",
    "\u0a0f": "ए", "\u0a10": "ऐ", "\u0a13": "ओ", "\u0a14": "औ",
    "\u0a15": "क", "\u0a16": "ख", "\u0a17": "ग", "\u0a18": "घ", "\u0a19": "ङ",
    "\u0a1a": "च", "\u0a1b": "छ", "\u0a1c": "ज", "\u0a1d": "झ", "\u0a1e": "ञ",
    "\u0a1f": "ट", "\u0a20": "ठ", "\u0a21": "ड", "\u0a22": "ढ", "\u0a23": "ण",
    "\u0a24": "त", "\u0a25": "थ", "\u0a26": "द", "\u0a27": "ध", "\u0a28": "न",
    "\u0a2a": "प", "\u0a2b": "फ", "\u0a2c": "ब", "\u0a2d": "भ", "\u0a2e": "म",
    "\u0a2f": "य", "\u0a30": "र", "\u0a32": "ल", "\u0a33": "ळ", "\u0a35": "व",
    "\u0a36": "श", "\u0a38": "स", "\u0a39": "ह",
    "\u0a3c": "़", "\u0a3e": "ा", "\u0a3f": "ि", "\u0a40": "ी",
    "\u0a41": "ु", "\u0a42": "ू", "\u0a47": "े", "\u0a48": "ै",
    "\u0a4b": "ो", "\u0a4c": "ौ", "\u0a4d": "्",
    "\u0a59": "ख़", "\u0a5a": "ग़", "\u0a5b": "ज़", "\u0a5c": "ड़", "\u0a5e": "फ़",
    "\u0a70": "ं",  # tippi → anusvara
    "\u0a72": "इ", "\u0a73": "उ", "\u0a74": "ओम",
}


def gurmukhi_to_devanagari(text: str) -> str:
    """Convert Gurmukhi Unicode to phonetic Devanagari so Hindi neural TTS pronounces Punjabi cleanly."""
    if not any("\u0a00" <= ch <= "\u0a7f" for ch in text):
        return text
    out: list[str] = []
    double_next = False
    for ch in text:
        if ch == "\u0a71":  # Gurmukhi addak (geminates next consonant)
            double_next = True
            continue
        mapped = _GURMUKHI_MAP.get(ch, ch)
        if double_next and "\u0915" <= mapped <= "\u0939":
            out.append(mapped)
            out.append("्")
            double_next = False
        else:
            double_next = False
        out.append(mapped)
    return "".join(out)


def compute_pcm_rms(pcm_bytes: bytes) -> float:
    """Compute RMS energy of 16-bit mono signed PCM audio."""
    usable = len(pcm_bytes) - (len(pcm_bytes) % 2)
    if usable < 2:
        return 0.0
    samples = array.array("h")
    samples.frombytes(pcm_bytes[:usable])
    if not samples:
        return 0.0
    sq_sum = sum(s * s for s in samples)
    return math.sqrt(sq_sum / len(samples))


def is_noise_hallucination(text: str) -> bool:
    raw = text.strip()
    if not raw:
        return True
    # Bracketed Whisper sound annotations e.g. [Music], (inaudible), ♪
    if re.fullmatch(r"[\[\(][^\]\)]{1,32}[\]\)]|[♪♫\.\s।॥?!,\-_]+", raw):
        return True
    cleaned = re.sub(r"[\s\W_]+", " ", raw.lower()).strip()
    if not cleaned:
        return True
    if raw.lower() in _WHISPER_NOISE_PHRASES or cleaned in _WHISPER_NOISE_PHRASES:
        return True
    if len(cleaned) <= 1:
        return True
    # Detect Whisper loop hallucinations where same word repeats >= 4 times
    words = cleaned.split()
    if len(words) >= 4 and len(set(words)) == 1:
        return True
    return False


def pcm_to_wav_bytes(pcm_bytes: bytes, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


SUPPORTED_AUTO_LANGUAGES = {"te-IN", "hi-IN", "ta-IN", "kn-IN", "en-IN"}

_AUTO_LANG_NAME_MAP: dict[str, str] = {
    "te": "te-IN", "telugu": "te-IN", "te-in": "te-IN",
    "hi": "hi-IN", "hindi": "hi-IN", "hi-in": "hi-IN",
    "ta": "ta-IN", "tamil": "ta-IN", "ta-in": "ta-IN",
    "kn": "kn-IN", "kannada": "kn-IN", "kn-in": "kn-IN",
    "en": "en-IN", "english": "en-IN", "en-in": "en-IN",
}

_ROMANIZED_MARKERS: dict[str, tuple[str, ...]] = {
    "te-IN": (
        "unnai", "unnayi", "unnadu", "pedda", "guntalu", "padipothunnai", "cheppandi",
        "maa", "naaku", "naku", "ikkada", "akkada", "ledu", "ledhu", "chala", "evaru",
        "roju", "nela", "varam", "vellali", "ravali", "pani", "neellu", "kavali", "ayindi",
    ),
    "hi-IN": (
        "hamare", "humare", "mohalle", "mohalla", "hai", "hain", "nahi", "nahin", "din se",
        "band hai", "kharab", "paani", "sadak", "gaddha", "gaddhe", "bijli", "bahut",
        "kardo", "karo", "bhaiya", "chahiye", "mera", "meri", "yahan", "wahan", "raha hai",
    ),
    "ta-IN": (
        "irukku", "irukanga", "illa", "illai", "inga", "anga", "romba", "pannunga",
        "theriyala", "enga", "namma", "thanni", "theru", "valikkuthu", "naal", "aachu",
        "kudunga", "venum", "pogum", "varum",
    ),
    "kn-IN": (
        "ide", "idhe", "illa", "illi", "alli", "namma", "madi", "maadi", "tumba",
        "thumba", "hegide", "beaku", "beku", "neeru", "raste", "gundi", "dinagalu",
        "hogide", "bartha", "kelsa",
    ),
}


def detect_language_from_text_and_hint(text: str, hint: Optional[str] = None) -> str:
    """Detect te-IN, hi-IN, ta-IN, kn-IN, or en-IN from script, Whisper/Sarvam hint, or Romanized markers."""
    # 1. Native Unicode script check is deterministic
    for ch in text:
        if "\u0c00" <= ch <= "\u0c7f":
            return "te-IN"
        if "\u0900" <= ch <= "\u097f":
            return "hi-IN"
        if "\u0b80" <= ch <= "\u0bff":
            return "ta-IN"
        if "\u0c80" <= ch <= "\u0cff":
            return "kn-IN"

    # 2. Check Romanized lexical markers before trusting generic English hints
    lowered = f" {re.sub(r'[^a-z0-9\s]+', ' ', text.lower())} "
    best_lang = ""
    best_score = 0
    for lang_code, markers in _ROMANIZED_MARKERS.items():
        score = sum(1 for m in markers if f" {m} " in lowered)
        if score > best_score:
            best_score = score
            best_lang = lang_code
    if best_score >= 1:
        return best_lang

    # 3. Map STT/LLM language hint
    if hint:
        h = hint.strip().lower()
        if h in ("urdu", "ur", "ur-in"):
            return "hi-IN"
        norm = _AUTO_LANG_NAME_MAP.get(h)
        if norm:
            return norm

    if text.strip():
        return "en-IN"
    return ""


def extract_json_object(raw: str) -> dict:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)

    candidates = [cleaned]
    match = re.search(r"\{[\s\S]*\}", cleaned)
    if match:
        candidates.append(match.group(0))

    for cand in candidates:
        for attempt in (cand, re.sub(r",\s*([}\]])", r"\1", cand)):
            try:
                parsed = json.loads(attempt, strict=False)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                continue
    raise json.JSONDecodeError("Unable to repair/parse JSON object", cleaned, 0)


def _is_real_key(val: str) -> bool:
    v = (val or "").strip()
    if not v:
        return False
    low = v.lower()
    return not (low.startswith("your_") or "placeholder" in low or low in ("changeme", "xxx"))


class FreeVoiceProvider(BaseVoiceProvider):
    """Zero-cost fast voice pipeline with multi-model fallback.

    STT  → Groq Whisper (with noise gate) or browser Web Speech API fallback
    LLM  → Groq fast JSON models, Gemini, or built-in keyless demo fallback
    TTS  → Microsoft Edge-TTS at brisk natural speaking pace
    """

    name = "free"

    def __init__(self) -> None:
        raw_groq = os.getenv("GROQ_API_KEY", "").strip()
        raw_gemini = os.getenv("GEMINI_API_KEY", "").strip()
        self.groq_key = raw_groq if _is_real_key(raw_groq) else ""
        self.gemini_key = raw_gemini if _is_real_key(raw_gemini) else ""
        self.groq_stt_model = (os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo").strip() or "whisper-large-v3-turbo")
        self.groq_llm_model = (os.getenv("GROQ_LLM_MODEL", "openai/gpt-oss-120b").strip() or "openai/gpt-oss-120b")
        self.gemini_model = (os.getenv("GEMINI_MODEL", "gemini-3-flash-preview").strip() or "gemini-3-flash-preview")

        self.stt_mode = "cloud" if self.groq_key else "browser"
        self._has_llm_key = bool(self.groq_key or self.gemini_key)

        if self.groq_key:
            self._llm_backend = "groq"
        elif self.gemini_key:
            self._llm_backend = "gemini"
        else:
            self._llm_backend = "demo_keyless"

        self.tts_mode = "edge"

        self._groq_client: object | None = None
        self._groq_loop: object | None = None
        self._groq_cooldown_until: float = 0.0
        self._http_client: httpx.AsyncClient | None = None
        self._http_loop: object | None = None

    def _get_http_client(self) -> httpx.AsyncClient:
        loop = asyncio.get_running_loop()
        if self._http_client is None or self._http_client.is_closed or self._http_loop is not loop:
            self._http_client = httpx.AsyncClient(timeout=18.0)
            self._http_loop = loop
        return self._http_client

    def _get_groq_client(self):
        from groq import AsyncGroq
        loop = asyncio.get_running_loop()
        if self._groq_client is None or self._groq_loop is not loop:
            # max_retries=0 avoids 10s+ SDK sleep on 429 so we fail over immediately
            self._groq_client = AsyncGroq(
                api_key=self.groq_key,
                max_retries=0,
                timeout=12.0,
            )
            self._groq_loop = loop
        return self._groq_client

    @property
    def capabilities(self) -> dict:
        llm_label = (
            "Groq"
            if self._llm_backend == "groq"
            else ("Gemini" if self._llm_backend == "gemini" else "Demo Fallback")
        )
        return {
            "provider": self.name,
            "stt_mode": self.stt_mode,
            "tts_mode": self.tts_mode,
            "llm": self._llm_backend,
            "has_llm_key": self._has_llm_key,
            "ready": True,
            "label": "Free Tier" if self._has_llm_key else "Demo Mode (No Key)",
            "detail": f"STT: {'Groq Whisper' if self.stt_mode == 'cloud' else 'Browser'} · "
                      f"LLM: {llm_label} · TTS: Edge Neural",
        }

    # ── STT ───────────────────────────────────────────────────────────────────

    async def transcribe_pcm(
        self,
        pcm_bytes: bytes,
        language_code: str,
        keyterms: Optional[list[str]] = None,
        mode: str = "codemix",
    ) -> str:
        if self.stt_mode == "browser":
            return ""
        # Require at least ~0.10s audio and above quiet ambient floor
        rms = compute_pcm_rms(pcm_bytes)
        if len(pcm_bytes) < 3200 or rms < 45:
            return ""

        wav_data = pcm_to_wav_bytes(pcm_bytes, sample_rate=16000)
        client = self._get_groq_client()
        # Full whisper-large-v3 is faster & far more accurate than -turbo for Indian accents.
        # Omit forced language="en" on en-IN so Hinglish/Hindi spoken while set to English isn't garbled.
        kwargs: dict = {
            "file": ("audio.wav", wav_data, "audio/wav"),
            "model": "whisper-large-v3",
            "response_format": "text",
            "temperature": 0.0,
        }
        if language_code != "en-IN":
            kwargs["language"] = WHISPER_LANG_MAP.get(language_code, "hi")

        try:
            result = await client.audio.transcriptions.create(**kwargs)  # type: ignore[union-attr]
            raw = (result if isinstance(result, str) else getattr(result, "text", "")) or ""
            text = raw.strip()
        except Exception as exc:
            if self.gemini_key and rms >= 110:
                logger.warning("Groq STT failover (%s), trying Gemini audio STT", type(exc).__name__)
                text = await self._gemini_transcribe_wav(wav_data, language_code)
            else:
                raise

        has_arabic = any("\u0600" <= ch <= "\u06ff" for ch in text)
        if self.gemini_key and rms >= 120 and has_arabic and language_code != "ur-IN":
            try:
                gemini_text = await self._gemini_transcribe_wav(wav_data, language_code)
                if gemini_text and not is_noise_hallucination(gemini_text):
                    text = gemini_text
            except Exception as g_exc:
                logger.debug("Gemini STT recovery skipped: %s", g_exc)

        if is_noise_hallucination(text):
            logger.debug("Filtered Whisper noise output: %r", text)
            return ""
        return text

    async def transcribe_auto(
        self,
        pcm_bytes: bytes,
        keyterms: Optional[list[str]] = None,
    ) -> tuple[str, str]:
        """High-accuracy spoken language auto-detection via whisper-large-v3 (instant & clean)."""
        if self.stt_mode == "browser":
            return "", ""
        rms = compute_pcm_rms(pcm_bytes)
        if len(pcm_bytes) < 3200 or rms < 45:
            return "", ""

        wav_data = pcm_to_wav_bytes(pcm_bytes, sample_rate=16000)
        client = self._get_groq_client()
        kwargs: dict = {
            "file": ("audio.wav", wav_data, "audio/wav"),
            "model": "whisper-large-v3",
            "response_format": "verbose_json",
            "temperature": 0.0,
        }

        raw_lang = ""
        text = ""
        try:
            result = await client.audio.transcriptions.create(**kwargs)  # type: ignore[union-attr]
            if isinstance(result, dict):
                text = str(result.get("text") or "").strip()
                raw_lang = str(result.get("language") or "").strip()
            else:
                text = str(getattr(result, "text", "") or "").strip()
                raw_lang = str(getattr(result, "language", "") or "").strip()
        except Exception as exc:
            if self.gemini_key and rms >= 110:
                logger.warning("Groq auto-STT failover (%s), trying Gemini audio auto-STT", type(exc).__name__)
                text, raw_lang = await self._gemini_transcribe_auto_wav(wav_data)
            else:
                raise

        has_arabic = any("\u0600" <= ch <= "\u06ff" for ch in text)
        if self.gemini_key and rms >= 120 and has_arabic:
            try:
                g_text, g_lang = await self._gemini_transcribe_auto_wav(wav_data)
                if g_text and not is_noise_hallucination(g_text):
                    text = g_text
                    if g_lang:
                        raw_lang = g_lang
            except Exception as g_exc:
                logger.debug("Gemini auto-STT verification skipped: %s", g_exc)

        if is_noise_hallucination(text):
            logger.debug("Filtered Whisper auto-STT noise output: %r", text)
            return "", ""

        detected = detect_language_from_text_and_hint(text, raw_lang)
        return text, detected

    async def _gemini_transcribe_auto_wav(self, wav_data: bytes) -> tuple[str, str]:
        """Auto-detect language + transcribe via Gemini multimodal audio."""
        b64 = base64.b64encode(wav_data).decode("ascii")
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models"
            f"/{self.gemini_model}:generateContent"
        )
        payload = {
            "contents": [{
                "role": "user",
                "parts": [
                    {
                        "text": (
                            "Listen to this Indian speaker and detect which language they are speaking among: "
                            "te-IN (Telugu), hi-IN (Hindi), ta-IN (Tamil), kn-IN (Kannada), or en-IN (English). "
                            "Transcribe exact spoken words in native script (preserving codemix & numbers). "
                            'Return ONLY JSON: {"text": "...", "language_code": "te-IN|hi-IN|ta-IN|kn-IN|en-IN"}'
                        )
                    },
                    {"inlineData": {"mimeType": "audio/wav", "data": b64}},
                ],
            }],
            "generationConfig": {"temperature": 0.0, "responseMimeType": "application/json", "maxOutputTokens": 240},
        }
        resp = await self._get_http_client().post(
            url,
            json=payload,
            headers={"x-goog-api-key": self.gemini_key},
        )
        resp.raise_for_status()
        data = resp.json()
        raw_content = str(data["candidates"][0]["content"]["parts"][0]["text"] or "{}")
        try:
            parsed = extract_json_object(raw_content)
            return str(parsed.get("text") or "").strip(), str(parsed.get("language_code") or "").strip()
        except Exception:
            return raw_content.strip(), ""

    async def _gemini_transcribe_wav(self, wav_data: bytes, language_code: str) -> str:
        """Emergency STT fallback using Gemini multimodal audio when Groq STT rate-limits."""
        b64 = base64.b64encode(wav_data).decode("ascii")
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models"
            f"/{self.gemini_model}:generateContent"
        )
        payload = {
            "contents": [{
                "role": "user",
                "parts": [
                    {
                        "text": (
                            f"Transcribe the exact speech in this audio clip ({language_code}, "
                            "preserve codemix & exact numbers in native script). "
                            "Return ONLY the raw spoken transcript, or empty string if only noise."
                        )
                    },
                    {"inlineData": {"mimeType": "audio/wav", "data": b64}},
                ],
            }],
            "generationConfig": {"temperature": 0.0, "maxOutputTokens": 180},
        }
        resp = await self._get_http_client().post(
            url,
            json=payload,
            headers={"x-goog-api-key": self.gemini_key},
        )
        resp.raise_for_status()
        data = resp.json()
        return str(data["candidates"][0]["content"]["parts"][0]["text"] or "").strip()

    # ── LLM ───────────────────────────────────────────────────────────────────

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.25,
    ) -> dict:
        if self._llm_backend == "demo_keyless":
            raise RuntimeError("API key not set — using offline demo fallback.")
        if self._llm_backend == "groq":
            if self.gemini_key and time.monotonic() < self._groq_cooldown_until:
                return await self._gemini_generate(system_prompt, user_prompt, temperature)
            try:
                return await self._groq_generate(system_prompt, user_prompt, temperature)
            except Exception as exc:
                if self.gemini_key:
                    self._groq_cooldown_until = time.monotonic() + 120.0
                    logger.warning("Groq LLM failover (%s), cooling down 120s → Gemini", type(exc).__name__)
                    return await self._gemini_generate(system_prompt, user_prompt, temperature)
                raise
        return await self._gemini_generate(system_prompt, user_prompt, temperature)

    async def _groq_generate(self, system_prompt: str, user_prompt: str, temperature: float) -> dict:
        from groq import BadRequestError, NotFoundError, RateLimitError
        client = self._get_groq_client()

        # Include fast JSON fallback so a JSON formatting/reasoning quirk fails over seamlessly
        candidates = [self.groq_llm_model] + [m for m in GROQ_FALLBACK_LLMS if m != self.groq_llm_model]

        last_exc: Exception | None = None
        for model_name in candidates:
            try:
                req: dict = {
                    "model": model_name,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": temperature,
                    "response_format": {"type": "json_object"},
                    "max_tokens": 900,
                }
                if "gpt-oss" in model_name:
                    req["reasoning_effort"] = "low"

                resp = await client.chat.completions.create(**req)  # type: ignore[union-attr]
                self.groq_llm_model = model_name
                content = resp.choices[0].message.content or "{}"
                return extract_json_object(content)
            except (NotFoundError, RateLimitError, BadRequestError) as exc:
                logger.warning("Groq model %s unavailable/failed (%s)", model_name, type(exc).__name__)
                last_exc = exc
                continue
        if last_exc:
            raise last_exc
        raise RuntimeError("No working Groq LLM model found.")

    async def _gemini_generate(self, system_prompt: str, user_prompt: str, temperature: float) -> dict:
        candidates = [self.gemini_model] + [m for m in GEMINI_FALLBACK_LLMS if m != self.gemini_model]
        last_err: str = "Gemini request failed"

        for model_name in candidates:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models"
                f"/{model_name}:generateContent"
            )
            gen_cfg: dict = {
                "temperature": temperature,
                "responseMimeType": "application/json",
                "maxOutputTokens": 1100,
            }
            # Avoid reasoning token bloat & truncation on Gemini 3 flash models
            if model_name.startswith("gemini-3") and "3.8" not in model_name:
                gen_cfg["thinkingConfig"] = {"thinkingLevel": "MINIMAL"}

            payload = {
                "systemInstruction": {"parts": [{"text": system_prompt}]},
                "contents": [{
                    "role": "user",
                    "parts": [{"text": user_prompt}],
                }],
                "generationConfig": gen_cfg,
            }
            resp = await self._get_http_client().post(
                url,
                json=payload,
                headers={"x-goog-api-key": self.gemini_key},
            )
            if resp.status_code in (404, 429, 503):
                logger.warning("Gemini model %s returned %s, trying fallback", model_name, resp.status_code)
                last_err = f"Gemini model {model_name} unavailable ({resp.status_code})"
                continue
            if resp.status_code == 400:
                data = resp.json()
                raise RuntimeError(
                    f"Gemini API error: {data.get('error', {}).get('message', resp.text[:200])}"
                )
            if resp.status_code == 403:
                raise RuntimeError(
                    "🔑 Invalid Gemini API key (HTTP 403). Check GEMINI_API_KEY in backend/.env."
                )
            resp.raise_for_status()
            self.gemini_model = model_name
            data = resp.json()
            content = data["candidates"][0]["content"]["parts"][0]["text"]
            return extract_json_object(content)

        raise RuntimeError(last_err)

    # ── TTS ───────────────────────────────────────────────────────────────────

    @staticmethod
    def _clean_for_speech(text: str, language_code: str = "") -> str:
        s = text.strip().translate(_INDIC_DIGIT_TRANS)
        s = s.replace("₹", "rupees ").replace("≤", "under ").replace("≥", "at least ")
        s = re.sub(r"[*_`#]+", "", s)
        # Edge-TTS hi-IN neural voices crash on Gurmukhi Unicode; convert phonetically to Devanagari
        if language_code == "pa-IN" or any("\u0a00" <= ch <= "\u0a7f" for ch in s):
            s = gurmukhi_to_devanagari(s)
        # Edge-TTS en-IN throws NoAudioReceived on non-Latin Indic characters
        if language_code == "en-IN":
            s = re.sub(r"[^\x00-\x7F]+", " ", s)
        s = re.sub(r"\s+", " ", s).strip()
        return s

    async def stream_tts(
        self,
        text: str,
        language_code: str,
        speaker: Optional[str] = None,
    ) -> AsyncIterator[bytes]:
        cleaned = self._clean_for_speech(text, language_code=language_code)
        if not cleaned:
            return

        voices = EDGE_VOICES.get(language_code, EDGE_VOICES["en-IN"])
        primary = speaker if speaker and speaker.endswith("Neural") else voices[0]
        # Split on sentence boundaries (. ? ! । ॥) so first sentence streams immediately
        sentences = [
            s.strip()
            for s in re.split(r"(?<=[.?!।॥])\s+", cleaned)
            if s.strip()
        ] or [cleaned]

        attempts: list[tuple[str, dict[str, str]]] = [
            (primary, {"rate": "+10%", "volume": "+10%"}),
            (voices[-1], {"rate": "+10%"}),
        ]

        for sentence in sentences:
            last_err: Exception | None = None
            sent_done = False
            for voice, prosody in attempts:
                yielded = False
                try:
                    communicate = edge_tts.Communicate(text=sentence, voice=voice, **prosody)
                    async for chunk in communicate.stream():
                        if chunk.get("type") == "audio":
                            data = chunk.get("data")
                            if data:
                                yielded = True
                                yield data
                        await asyncio.sleep(0)
                    if yielded:
                        sent_done = True
                        break
                except Exception as e:
                    last_err = e
                    if yielded:
                        sent_done = True
                        break
                    logger.warning("Edge-TTS attempt (%s) failed: %s", voice, e)
            if not sent_done:
                raise RuntimeError(f"Edge-TTS error: {last_err or 'No audio received'}")
