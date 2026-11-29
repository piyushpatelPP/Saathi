from __future__ import annotations

import asyncio
import difflib
import json
import logging
import os
import re
import time
import uuid
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

import datetime
import pathlib
import smtplib
import sqlite3
from email.message import EmailMessage

from prompts import (
    BRIEFING_PARSER_SYSTEM_PROMPT,
    DEBRIEF_SYSTEM_PROMPT,
    DIGITAL_CATEGORIES,
    DIGITAL_INTAKE_SYSTEM_PROMPT,
    DIGITAL_LANG_NAMES,
    DIGITAL_PETITION_SYSTEM_PROMPT,
    DIGITAL_RETRY_PROMPTS,
    DIGITAL_SLOT_TURN_PROMPT,
    LANGUAGE_NAMES,
    LANGUAGE_SLANG_NOTES,
    NATIVE_OPENER_BANNERS,
    OPENER_SYSTEM_PROMPT,
    PROXY_TURN_SYSTEM_PROMPT,
    REPHRASE_TURN_PROMPT,
    STEP_IN_PROMPT,
    USER_DECISION_FOLLOWUP_PROMPT,
)
from providers.base import BaseVoiceProvider
from providers.free_provider import FreeVoiceProvider, compute_pcm_rms
from providers.sarvam_provider import SarvamVoiceProvider
from state_machine import ApprovalContext, ChecklistItem, DigitalPortalPayload, DigitalReceipt, DigitalTaskState, TakeawayData, TakeawayFact, TaskState

load_dotenv(override=False)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("saathi.backend")

DB_PATH = pathlib.Path(
    os.getenv("SAATHI_DB_PATH") or (pathlib.Path(__file__).parent / "grievances.db")
)
DB_PATH.parent.mkdir(parents=True, exist_ok=True)


def init_db() -> None:
    try:
        conn = sqlite3.connect(str(DB_PATH))
        conn.execute("""
            CREATE TABLE IF NOT EXISTS grievances (
                id TEXT PRIMARY KEY,
                session_id TEXT,
                tracking_id TEXT,
                portal_name TEXT,
                portal_url TEXT,
                department TEXT,
                category TEXT,
                ward_landmark TEXT,
                formal_subject TEXT,
                formal_description TEXT,
                gps_lat REAL DEFAULT 0.0,
                gps_lng REAL DEFAULT 0.0,
                gps_label TEXT DEFAULT '',
                attached_photo_name TEXT,
                attached_photo_data_url TEXT,
                expected_timeline TEXT,
                helpline TEXT DEFAULT '1902',
                submitted_at TEXT,
                detected_lang TEXT,
                dispatch_status TEXT DEFAULT 'filed',
                spoken_confirmation TEXT
            )
        """)
        conn.commit()
        conn.close()
    except sqlite3.DatabaseError as exc:
        logger.warning("Corrupted SQLite DB detected (%s); recreating clean table.", exc)
        try:
            if DB_PATH.exists():
                DB_PATH.replace(DB_PATH.with_suffix(".db.bak"))
        except Exception:
            pass
        conn = sqlite3.connect(str(DB_PATH))
        conn.execute("""
            CREATE TABLE IF NOT EXISTS grievances (
                id TEXT PRIMARY KEY,
                session_id TEXT,
                tracking_id TEXT,
                portal_name TEXT,
                portal_url TEXT,
                department TEXT,
                category TEXT,
                ward_landmark TEXT,
                formal_subject TEXT,
                formal_description TEXT,
                gps_lat REAL DEFAULT 0.0,
                gps_lng REAL DEFAULT 0.0,
                gps_label TEXT DEFAULT '',
                attached_photo_name TEXT,
                attached_photo_data_url TEXT,
                expected_timeline TEXT,
                helpline TEXT DEFAULT '1902',
                submitted_at TEXT,
                detected_lang TEXT,
                dispatch_status TEXT DEFAULT 'filed',
                spoken_confirmation TEXT
            )
        """)
        conn.commit()
        conn.close()


init_db()


def _save_grievance_row(row: dict) -> str:
    gid = str(row.get("id") or uuid.uuid4())
    conn = sqlite3.connect(str(DB_PATH))
    conn.execute(
        """INSERT OR REPLACE INTO grievances
           (id, session_id, tracking_id, portal_name, portal_url, department, category,
            ward_landmark, formal_subject, formal_description,
            gps_lat, gps_lng, gps_label, attached_photo_name, attached_photo_data_url,
            expected_timeline, helpline, submitted_at, detected_lang, dispatch_status, spoken_confirmation)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            gid,
            str(row.get("session_id") or ""),
            str(row.get("tracking_id") or ""),
            str(row.get("portal_name") or ""),
            str(row.get("portal_url") or "https://pgportal.gov.in/"),
            str(row.get("department") or ""),
            str(row.get("category") or ""),
            str(row.get("ward_landmark") or ""),
            str(row.get("formal_subject") or ""),
            str(row.get("formal_description") or ""),
            float(row.get("gps_lat") or 0.0),
            float(row.get("gps_lng") or 0.0),
            str(row.get("gps_label") or ""),
            str(row.get("attached_photo_name") or ""),
            str(row.get("attached_photo_data_url") or ""),
            str(row.get("expected_timeline") or "48 hours"),
            str(row.get("helpline") or "1902"),
            str(row.get("submitted_at") or datetime.datetime.now(datetime.timezone.utc).isoformat()),
            str(row.get("detected_lang") or "en-IN"),
            str(row.get("dispatch_status") or "filed"),
            str(row.get("spoken_confirmation") or ""),
        ),
    )
    conn.commit()
    conn.close()
    return gid

app = FastAPI(title="SaathiVoice Real-Time Backend", version="2.0.0")

cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["*"],
    allow_origin_regex=r"^https?://.*$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Provider factory ───────────────────────────────────────────────────────────

def clean_error_message(exc: Exception) -> str:
    """Convert any exception into a concise, user-friendly toast message."""
    msg = str(exc)
    # Already cleaned by sarvam_provider
    if "🔑" in msg or "🌐" in msg or "⚡" in msg:
        return msg
    if "GROQ_API_KEY" in msg or "GEMINI_API_KEY" in msg:
        return msg  # Already descriptive
    if "invalid_api_key" in msg.lower() or "ForbiddenError" in type(exc).__name__:
        return "🔑 API key rejected (HTTP 403). Check your keys in backend/.env or switch to Free Tier."
    if "rate_limit" in msg.lower() or "429" in msg:
        return "⚡ Rate limit hit. Wait a few seconds and try again."
    if "connection" in msg.lower() or "timeout" in msg.lower():
        return "🌐 Network error. Check internet connection."
    if len(msg) > 180:
        return msg[:177] + "…"
    return msg


def _is_real_key(val: str) -> bool:
    v = (val or "").strip()
    if not v:
        return False
    low = v.lower()
    return not (low.startswith("your_") or "placeholder" in low or low in ("changeme", "xxx"))


def build_provider(mode: Optional[str] = None) -> BaseVoiceProvider:
    """Instantiate the appropriate voice provider based on env + optional override."""
    if mode is None:
        mode = (
            os.getenv("VOICE_PROVIDER", "").strip().lower()
            or os.getenv("VOICE_MODE", "").strip().lower()
        )

    # Auto-detect: if Sarvam key is real and mode not explicitly "free" → try sarvam
    sarvam_key = os.getenv("SARVAM_API_KEY", "").strip()
    sarvam_key_valid = _is_real_key(sarvam_key)

    if mode == "sarvam" or (not mode and sarvam_key_valid):
        logger.info("Initializing SarvamVoiceProvider")
        return SarvamVoiceProvider()

    logger.info("Initializing FreeVoiceProvider (Groq/Gemini/Demo + Edge-TTS)")
    return FreeVoiceProvider()


# Module-level default provider (lazy, re-tried on first request if init failed)
_default_provider: Optional[BaseVoiceProvider] = None
_default_provider_error: Optional[str] = None

try:
    _default_provider = build_provider()
except Exception as exc:
    _default_provider_error = clean_error_message(exc)
    logger.warning("Default voice provider init failed: %s", exc)


def get_default_provider() -> BaseVoiceProvider:
    global _default_provider, _default_provider_error
    if _default_provider is not None:
        return _default_provider
    try:
        _default_provider = build_provider()
        _default_provider_error = None
        return _default_provider
    except Exception as exc:
        raise RuntimeError(clean_error_message(exc)) from exc

# ── REST endpoints ─────────────────────────────────────────────────────────────

@app.get("/health")
async def health() -> dict:
    p = _default_provider
    has_any_key = any(
        _is_real_key(os.getenv(k, ""))
        for k in ("SARVAM_API_KEY", "GROQ_API_KEY", "GEMINI_API_KEY")
    )
    return {
        "status": "ok" if p is not None else "needs_config",
        "provider": p.name if p else os.getenv("VOICE_PROVIDER", "free"),
        "has_keys": has_any_key,
        "capabilities": p.capabilities if p else {},
        "error": _default_provider_error,
    }


@app.get("/api/config")
async def get_config() -> dict:
    p = _default_provider
    has_sarvam = _is_real_key(os.getenv("SARVAM_API_KEY", ""))
    has_groq = _is_real_key(os.getenv("GROQ_API_KEY", ""))
    has_gemini = _is_real_key(os.getenv("GEMINI_API_KEY", ""))
    keyless_notice = (
        None
        if (has_sarvam or has_groq or has_gemini)
        else "API key not set — running interactive Demo Mode. Add GROQ_API_KEY, GEMINI_API_KEY, or SARVAM_API_KEY in .env for live AI."
    )
    return {
        "provider": p.name if p else "free",
        "ready": p is not None,
        "capabilities": p.capabilities if p else {"provider": "free", "stt_mode": "browser"},
        "error": _default_provider_error or keyless_notice,
        "has_sarvam_key": has_sarvam,
        "has_groq_key": has_groq,
        "has_gemini_key": has_gemini,
        "source_languages": [
            {"code": "en-IN", "label": "English", "native": "English"},
            {"code": "hi-IN", "label": "Hindi", "native": "हिन्दी"},
            {"code": "pa-IN", "label": "Punjabi", "native": "ਪੰਜਾਬੀ"},
            {"code": "doi-IN", "label": "Dogri", "native": "डोगरी"},
            {"code": "gu-IN", "label": "Gujarati", "native": "ગુજરાતી"},
            {"code": "ur-IN", "label": "Urdu", "native": "اردو"},
        ],
        "target_languages": [
            {"code": "te-IN", "label": "Telugu", "native": "తెలుగు"},
            {"code": "ta-IN", "label": "Tamil", "native": "தமிழ்"},
            {"code": "kn-IN", "label": "Kannada", "native": "ಕನ್ನಡ"},
            {"code": "bn-IN", "label": "Bengali", "native": "বাংলা"},
            {"code": "mr-IN", "label": "Marathi", "native": "मराठी"},
            {"code": "hi-IN", "label": "Hindi", "native": "हिन्दी"},
            {"code": "pa-IN", "label": "Punjabi", "native": "ਪੰਜਾਬੀ"},
            {"code": "doi-IN", "label": "Dogri", "native": "डोगरी"},
            {"code": "gu-IN", "label": "Gujarati", "native": "ગુજરાતી"},
            {"code": "ur-IN", "label": "Urdu", "native": "اردو"},
        ],
        "native_banners": NATIVE_OPENER_BANNERS,
    }

_SCRIPT_RANGES: dict[str, tuple[int, int]] = {
    "hi-IN": (0x0900, 0x097F),
    "mr-IN": (0x0900, 0x097F),
    "doi-IN": (0x0900, 0x097F),
    "bn-IN": (0x0980, 0x09FF),
    "pa-IN": (0x0A00, 0x0A7F),
    "gu-IN": (0x0A80, 0x0AFF),
    "ta-IN": (0x0B80, 0x0BFF),
    "te-IN": (0x0C00, 0x0C7F),
    "kn-IN": (0x0C80, 0x0CFF),
    "ur-IN": (0x0600, 0x06FF),
}


def _has_wrong_script(text: str, lang_code: str) -> bool:
    """Detect when LLM leaked a wrong language/script (e.g. Hindi Devanagari for en-IN)."""
    if not text or not text.strip():
        return False
    indic_ranges = set(_SCRIPT_RANGES.values())
    if lang_code == "en-IN":
        return any(lo <= ord(ch) <= hi for ch in text for lo, hi in indic_ranges)
    expected = _SCRIPT_RANGES.get(lang_code)
    if not expected:
        return False
    exp_lo, exp_hi = expected
    has_expected = any(exp_lo <= ord(ch) <= exp_hi for ch in text)
    # Check if text contains characters from a DIFFERENT Indic script block
    has_other_indic = any(
        (lo <= ord(ch) <= hi) and (lo, hi) != expected
        for ch in text
        for lo, hi in indic_ranges
    )
    if has_other_indic and not has_expected:
        return True
    # Also flag pure-ASCII response when an Indic native script was expected
    if not has_expected and any("a" <= ch.lower() <= "z" for ch in text):
        return True
    return False


_PROXY_CLOSING_LINES: dict[str, str] = {
    "en-IN": "Got everything I need, thanks so much for helping!",
    "hi-IN": "ठीक है भैया, सारी जानकारी मिल गई, बहुत धन्यवाद!",
    "te-IN": "సరే అన్నా, వివరాలు అన్నీ తెలిశాయి, చాలా థాంక్స్!",
    "ta-IN": "சரி அண்ணா, எல்லா விவரமும் கிடைச்சுது, ரொம்ப நன்றி!",
    "kn-IN": "ಸರಿ ಅಣ್ಣ, ಎಲ್ಲ ಮಾಹಿತಿ ಸಿಕ್ಕಿತು, ತುಂಬಾ ಧನ್ಯವಾದ!",
    "bn-IN": "ঠিক আছে দাদা, সব তথ্য পেয়ে গেছি, অনেক ধন্যবাদ!",
    "mr-IN": "ठीक आहे दादा, सगळी माहिती मिळाली, खूप धन्यवाद!",
    "pa-IN": "ਠੀਕ ਆ ਵੀਰ, ਸਾਰੀ ਗੱਲ ਪਤਾ ਲੱਗ ਗਈ, ਬਹੁਤ ਧੰਨਵਾਦ!",
    "gu-IN": "સારું ભાઈ, બધી માહિતી મળી ગઈ, ખૂબ આભાર!",
    "ur-IN": "ٹھیک ہے بھائی، ساری جانکاری مل گئی، بہت شکریہ!",
}

_PHOTO_PICKER_PROMPTS: dict[str, str] = {
    "en-IN": "Sure! Select your photo from the file manager now.",
    "hi-IN": "ठीक है! अभी फ़ाइल मैनेजर से अपनी फ़ोटो चुनें।",
    "te-IN": "సరే! ఇప్పుడే ఫైల్ మేనేజర్ నుండి మీ ఫోటో ఎంచుకోండి.",
    "ta-IN": "சரி! இப்போது கோப்பு மேலாளரில் உங்கள் புகைப்படத்தைத் தேர்ந்தெடுக்கவும்.",
    "kn-IN": "ಸರಿ! ಈಗಲೇ ಫೈಲ್ ಮ್ಯಾನೇಜರ್‌ನಿಂದ ನಿಮ್ಮ ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ.",
}

_NEGATIVE_PHOTO_RE = re.compile(
    r"\b(no photo|without photo|don'?t have|no image|no pic|skip|submit directly|submit now|nahi|mat|bina photo|illa|vaddu|beda)\b|नहीं|मत|बिना फोटो|वद्दु|వద్దు|இல்லை|வேண்டாம்|ಬೇಡ",
    re.IGNORECASE,
)

_POSITIVE_PHOTO_RE = re.compile(
    r"\b(photo|picture|image|pic|gallery|file manager)\b|फोटो|फ़ोटो|तस्वीर|ఫోటో|పెడతా|అప్‌లోడ్|புகைப்படம்|ஃபோட்டோ|ಫೋಟೋ|ಅಪ್‌ಲೋಡ್",
    re.IGNORECASE,
)

_POSITIVE_YES_RE = re.compile(
    r"\b(yes|yeah|yep|sure|ok|okay|upload|attach|add|haan|ha|ji|avunu|aam|aama|houdu|karunga|bhejta)\b|हाँ|हां|जी|అవును|ஆம்|ಹೌದು",
    re.IGNORECASE,
)


def _wants_photo_upload(text: str, asking_photo: bool) -> bool:
    if not text or _NEGATIVE_PHOTO_RE.search(text):
        return False
    if _POSITIVE_PHOTO_RE.search(text):
        return True
    if asking_photo and _POSITIVE_YES_RE.search(text):
        return True
    return False


def _declines_photo_upload(text: str, asking_photo: bool) -> bool:
    if not text:
        return False
    if _NEGATIVE_PHOTO_RE.search(text):
        return True
    if asking_photo and re.search(r"\b(no|nope|nah|submit|done)\b", text, re.IGNORECASE):
        return True
    return False


class SessionOrchestrator:
    MAX_AUDIO_BYTES = 16000 * 2 * 30  # 30 s cap

    def __init__(self, ws: WebSocket, session_id: str) -> None:
        self.ws = ws
        self.state = TaskState(session_id=session_id)
        self.digital = DigitalTaskState()
        self.audio_buffer = bytearray()
        self.send_lock = asyncio.Lock()
        self.active_turn_task: Optional[asyncio.Task] = None
        self.closed = False
        # Session-level provider (can be switched at runtime)
        self._session_provider: Optional[BaseVoiceProvider] = None
        # Client audio playback sync (prevents premature mic activation & clipped goodbyes)
        self.client_playback_ack: bool = False
        self._active_tts_turn_id: Optional[str] = None
        self._playback_done_event: asyncio.Event = asyncio.Event()
        self._capturing_user_voice: bool = False

    def get_provider(self) -> BaseVoiceProvider:
        return self._session_provider or get_default_provider()

    def _get_backup_free_provider(self) -> Optional[FreeVoiceProvider]:
        if not hasattr(self, "_backup_free"):
            self._backup_free: Optional[FreeVoiceProvider] = None
        if self._backup_free is None:
            try:
                self._backup_free = FreeVoiceProvider()
            except Exception:
                return None
        return self._backup_free

    def _deterministic_json_fallback(self, system_prompt: str, user_prompt: str) -> dict:
        """Last-resort deterministic state fallback so live sessions never crash if all cloud LLMs fail or no key is set."""
        if "BRIEFING_PARSER" in system_prompt or '"checklist"' in system_prompt:
            m_instr = re.search(r'User instruction:\s*"([^"]+)"', user_prompt)
            clean_obj = (m_instr.group(1) if m_instr else user_prompt).strip()[:120]
            return {
                "objective": clean_obj,
                "local_context_role": "Local",
                "persona_hint": "Anna",
                "checklist": [
                    {"id": "main_detail", "label": "Confirm Request", "question_intent": clean_obj[:100]}
                ],
                "hard_guardrails": [],
                "keyterms": [],
                "opener_spoken": NATIVE_OPENER_BANNERS.get(self.state.target_lang, {}).get(
                    "native", "Hello, could you help me with a quick question?"
                ),
                "opener_gloss": "Hello, asking quickly for my friend.",
                "opener_probing_label": "Checking details…",
            }
        if "spoken_question" in system_prompt or "detected_lang" in system_prompt:
            lang = self.digital.preview_lang or "en-IN"
            low = user_prompt.lower()
            cat_id = self.digital.category_id or "pothole"
            if any(w in low for w in ("light", "lamp", "bijli", "bulb", "pole", "లైట్", "लाइट")):
                cat_id = "streetlight"
            elif any(w in low for w in ("water", "pipe", "leak", "paani", "నీళ్ళు")):
                cat_id = "water"
            elif any(w in low for w in ("clinic", "hospital", "doctor", "opd", "medicine")):
                cat_id = "clinic"
            elif any(w in low for w in ("ration", "bill", "card")):
                cat_id = "ration"
            q = DIGITAL_CATEGORIES.get(cat_id, {}).get("card_prompt", {}).get(
                lang, "Which exact area or landmark is this at?"
            )
            return {
                "detected_lang": lang,
                "category_id": cat_id,
                "issue_value": user_prompt.replace('User said: "', "").rstrip('"')[:100],
                "location_value": None,
                "duration_value": None,
                "asking_slot": "location",
                "spoken_question": q,
                "question_english_gloss": "Which exact area or landmark is this at?",
            }
        if "asking_slot" in system_prompt or "updated_slots" in system_prompt:
            reply_clean = user_prompt.replace('User replied: "', "").rstrip('"').strip()
            slots_now = self.digital.slots_dict()
            if not slots_now.get("location"):
                return {
                    "user_english_gloss": reply_clean,
                    "updated_slots": {"location": reply_clean[:100]},
                    "next_action": "ASK",
                    "asking_slot": "duration",
                    "spoken_reply": "How long has this issue been happening?",
                    "english_gloss": "How long has this issue been happening?",
                }
            if not slots_now.get("duration"):
                return {
                    "user_english_gloss": reply_clean,
                    "updated_slots": {"duration": reply_clean[:80]},
                    "next_action": "OFFER_PHOTO",
                    "asking_slot": "photo",
                    "spoken_reply": "Would you like to attach a photo or submit right away?",
                    "english_gloss": "Would you like to attach a photo or submit right away?",
                }
            return {
                "user_english_gloss": reply_clean,
                "updated_slots": {},
                "next_action": "READY_TO_SUBMIT",
                "asking_slot": None,
                "spoken_reply": "Got it, filling your form now.",
                "english_gloss": "Got it, filling your form now.",
            }
        if "formal_subject" in system_prompt:
            return {
                "ward_landmark": self.digital.gps_label or "Local Ward / Area",
                "duration_reported": "Reported today",
                "urgency": "High",
                "formal_subject": f"Citizen Grievance: {self.digital.category_id or 'Civic Issue'}",
                "formal_description": "Formal citizen request reported via Saathi voice intake requiring prompt departmental attention.",
                "spoken_confirmation": "Your report has been filed successfully. Thank you for using Saathi.",
            }
        pending = self.state.pending_items()
        next_c = pending[0] if pending else None
        return {
            "local_speaker_gloss": user_prompt,
            "unclear_audio": False,
            "updated_facts": [],
            "violated_guardrail": None,
            "recommended_counter": None,
            "approval_spoken_prompt": None,
            "next_action": "CONTINUE" if next_c else "COMPLETE",
            "next_checklist_item": {"id": next_c.id, "label": next_c.label} if next_c else {"id": None, "label": None},
            "spoken_reply": NATIVE_OPENER_BANNERS.get(self.state.target_lang, {}).get(
                "native", "Okay, could you tell me a little more?"
            ),
            "english_gloss": "Okay, could you tell me a little more?",
            "takeaway": None if next_c else {
                "headline": self.state.objective or "Conversation completed",
                "spoken_summary": "Finished checking the details with the local person.",
                "takeaway_facts": [
                    {"label": k, "value": v, "highlight": True, "original_quote": None}
                    for k, v in self.state.collected_facts.items()
                ],
                "action_advice": None,
            },
        }

    def _enforce_schema_defaults(self, res: dict, system_prompt: str, user_prompt: str) -> dict:
        """Guarantee malformed/partial LLM JSON never drops required keys or types."""
        if not isinstance(res, dict):
            return self._deterministic_json_fallback(system_prompt, user_prompt)
        out = dict(res)
        if "checklist" in system_prompt:
            if not isinstance(out.get("checklist"), list):
                out["checklist"] = []
            if not isinstance(out.get("hard_guardrails"), list):
                out["hard_guardrails"] = []
            if not isinstance(out.get("keyterms"), list):
                out["keyterms"] = []
            out.setdefault("objective", user_prompt[:120])
        if "violated_guardrail" in system_prompt:
            if not isinstance(out.get("updated_facts"), list):
                out["updated_facts"] = []
            act = str(out.get("next_action") or "CONTINUE").upper()
            if act not in ("CONTINUE", "COMPLETE", "ASK_USER_APPROVAL"):
                out["next_action"] = "CONTINUE"
            out.setdefault("spoken_reply", "")
        if "spoken_question" in system_prompt:
            out.setdefault("detected_lang", self.digital.preview_lang or "en-IN")
            out.setdefault("category_id", self.digital.category_id or "pothole")
        if "asking_slot" in system_prompt:
            if not isinstance(out.get("updated_slots"), dict):
                out["updated_slots"] = {}
            act = str(out.get("next_action") or "ASK").upper()
            if act not in ("ASK", "OFFER_PHOTO", "AWAIT_PHOTO", "READY_TO_SUBMIT"):
                out["next_action"] = "ASK"
        if "takeaway_facts" in system_prompt or isinstance(out.get("takeaway"), dict):
            tk = out.get("takeaway") if isinstance(out.get("takeaway"), dict) else out
            if isinstance(tk, dict) and "takeaway_facts" in tk and not isinstance(tk["takeaway_facts"], list):
                tk["takeaway_facts"] = []
        return out

    async def generate_json_resilient(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.25,
    ) -> dict:
        """Multi-provider LLM failover (>8s timeout): Active -> Free (Groq -> Gemini) -> Deterministic."""
        provider = self.get_provider()
        try:
            raw = await asyncio.wait_for(
                provider.generate_json(system_prompt, user_prompt, temperature),
                timeout=8.5,
            )
            return self._enforce_schema_defaults(raw, system_prompt, user_prompt)
        except Exception as primary_exc:
            logger.warning("Primary LLM (%s) failed: %s", provider.name, primary_exc)
            if provider.name != "free":
                backup = self._get_backup_free_provider()
                if backup:
                    try:
                        raw = await asyncio.wait_for(
                            backup.generate_json(system_prompt, user_prompt, temperature),
                            timeout=8.5,
                        )
                        return self._enforce_schema_defaults(raw, system_prompt, user_prompt)
                    except Exception as backup_exc:
                        logger.warning("Backup Free LLM failed: %s", backup_exc)
            return self._deterministic_json_fallback(system_prompt, user_prompt)

    async def transcribe_pcm_resilient(
        self,
        pcm_bytes: bytes,
        language_code: str,
        keyterms: Optional[list[str]] = None,
        mode: str = "codemix",
    ) -> str:
        provider = self.get_provider()
        try:
            return await asyncio.wait_for(
                provider.transcribe_pcm(pcm_bytes, language_code, keyterms=keyterms, mode=mode),
                timeout=10.0,
            )
        except Exception as exc:
            logger.warning("Primary STT (%s) failed: %s", provider.name, exc)
            if provider.name != "free":
                backup = self._get_backup_free_provider()
                if backup:
                    try:
                        return await backup.transcribe_pcm(pcm_bytes, language_code, keyterms=keyterms, mode=mode)
                    except Exception:
                        pass
            return ""

    async def transcribe_auto_resilient(
        self,
        pcm_bytes: bytes,
        keyterms: Optional[list[str]] = None,
    ) -> tuple[str, str]:
        provider = self.get_provider()
        try:
            return await asyncio.wait_for(
                provider.transcribe_auto(pcm_bytes, keyterms=keyterms),
                timeout=10.0,
            )
        except Exception as exc:
            logger.warning("Primary auto-STT (%s) failed: %s", provider.name, exc)
            if provider.name != "free":
                backup = self._get_backup_free_provider()
                if backup:
                    try:
                        return await backup.transcribe_auto(pcm_bytes, keyterms=keyterms)
                    except Exception:
                        pass
            return "", ""

    async def switch_provider(self, target: str) -> None:
        """Switch the session's voice provider at runtime."""
        try:
            new_p = build_provider(target)
            self._session_provider = new_p
            logger.info("Session %s switched to provider: %s", self.state.session_id, new_p.name)
            await self.send_json({
                "type": "provider_switched",
                "provider": new_p.name,
                "capabilities": new_p.capabilities,
            })
        except Exception as exc:
            await self.send_json({
                "type": "error_toast",
                "message": clean_error_message(exc),
            })

    async def send_json(self, payload: dict) -> None:
        if self.closed:
            return
        async with self.send_lock:
            await self.ws.send_text(json.dumps(payload, ensure_ascii=False))

    async def send_bytes(self, data: bytes) -> None:
        if self.closed or not data:
            return
        async with self.send_lock:
            await self.ws.send_bytes(data)

    async def emit_state_change(self, detail: Optional[str] = None) -> None:
        p = self._session_provider or _default_provider
        await self.send_json({
            "type": "state_change",
            "status": self.state.status,
            "detail": detail,
            "source_lang": self.state.source_lang,
            "target_lang": self.state.target_lang,
            "last_latency_ms": self.state.last_latency_ms,
            "banner": NATIVE_OPENER_BANNERS.get(
                self.state.target_lang, NATIVE_OPENER_BANNERS["te-IN"]
            ),
            "stt_mode": p.stt_mode if p else "browser",
            "tts_mode": p.tts_mode if p else "browser",
            "provider": p.name if p else "free",
            "provider_caps": p.capabilities if p else {},
        })

    async def cancel_active_turn(self, reason: str = "cancelled") -> None:
        self._active_tts_turn_id = None
        self._playback_done_event.set()
        task = self.active_turn_task
        had_task = task is not None and not task.done()
        if had_task:
            task.cancel()  # type: ignore[union-attr]
            try:
                await task  # type: ignore[union-attr]
            except asyncio.CancelledError:
                pass
            except Exception as exc:
                logger.debug("Cancelled task cleanup (%s): %s", reason, exc)
        self.active_turn_task = None
        if had_task:
            await self.send_json({"type": "audio_flush", "reason": reason})

    def launch_turn(self, coro) -> None:
        async def _runner() -> None:
            try:
                await coro
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                msg = clean_error_message(exc)
                logger.error("Turn error: %s", exc)
                await self.send_json({"type": "error_toast", "message": msg})
                if self.state.status in ("THINKING", "AGENT_SPEAKING", "PARSING_BRIEF", "WRAPPING_UP"):
                    self.state.status = (
                        "LISTENING_TO_LOCAL"
                        if self.state.objective
                        else "IDLE"
                    )
                    await self.emit_state_change("Ready")

        self.active_turn_task = asyncio.create_task(_runner())

    async def stream_speech(
        self,
        text: str,
        language_code: str,
        purpose: str,
        turn_start_ts: float,
        wait_for_playback: bool = True,
    ) -> None:
        provider = self.get_provider()
        turn_id = uuid.uuid4().hex[:8]
        first_chunk = True
        total_bytes = 0
        self._active_tts_turn_id = turn_id
        self._playback_done_event.clear()

        await self.send_json({
            "type": "tts_start",
            "turn_id": turn_id,
            "codec": "mp3",
            "purpose": purpose,
            "language_code": language_code,
            "text": text,  # always include text for browser fallback
        })
        try:
            async for chunk in provider.stream_tts(text=text, language_code=language_code):
                if first_chunk:
                    first_chunk = False
                    ttfa_ms = int((time.perf_counter() - turn_start_ts) * 1000)
                    self.state.last_latency_ms = ttfa_ms
                    await self.send_json({"type": "latency_update", "latency_ms": ttfa_ms})
                total_bytes += len(chunk)
                await self.send_bytes(chunk)
        except Exception as e:
            logger.warning("Primary TTS (%s) error (%s): %s", provider.name, purpose, e)
            edge_ok = False
            if first_chunk and provider.name != "free":
                backup = self._get_backup_free_provider()
                if backup:
                    try:
                        async for chunk in backup.stream_tts(text=text, language_code=language_code):
                            if first_chunk:
                                first_chunk = False
                                ttfa_ms = int((time.perf_counter() - turn_start_ts) * 1000)
                                self.state.last_latency_ms = ttfa_ms
                                await self.send_json({"type": "latency_update", "latency_ms": ttfa_ms})
                            total_bytes += len(chunk)
                            await self.send_bytes(chunk)
                        edge_ok = True
                    except Exception as edge_exc:
                        logger.warning("Backup Edge-TTS failed (%s): %s", purpose, edge_exc)
            if not edge_ok and first_chunk:
                await self.send_json({
                    "type": "tts_fallback",
                    "text": text,
                    "language_code": language_code,
                    "turn_id": turn_id,
                })
        finally:
            await self.send_json({"type": "tts_end", "turn_id": turn_id, "purpose": purpose})

        if wait_for_playback and self.client_playback_ack and not self.closed and text.strip():
            # Wait for client to finish playing audio (preemptible immediately via tts_playback_done / barge_in)
            word_count = max(1, len(text.split()))
            est_sec = max(1.5, word_count * 0.45)
            # Edge-TTS is ~6 KB/sec (48kbps) -> refine upper bound from audio payload when available
            if total_bytes > 0:
                est_sec = max(1.2, total_bytes / 5800.0)
            timeout_sec = min(14.0, est_sec + 2.8)
            try:
                await asyncio.wait_for(self._playback_done_event.wait(), timeout=timeout_sec)
            except asyncio.TimeoutError:
                logger.debug("Playback ack timed out after %.1fs for turn %s", timeout_sec, turn_id)
            finally:
                if self._active_tts_turn_id == turn_id:
                    self._active_tts_turn_id = None

    # ── Stage handlers (unchanged from v1, just use self.get_provider()) ────────

    async def handle_end_briefing(self, text_override: Optional[str] = None) -> None:
        provider = self.get_provider()
        t0 = time.perf_counter()
        pcm_snapshot = bytes(self.audio_buffer)
        self.audio_buffer.clear()

        self.state.status = "PARSING_BRIEF"
        await self.emit_state_change("Understanding your request…")

        raw_instruction = (text_override or "").strip()
        if not raw_instruction:
            # In browser-STT mode the frontend should have sent text_override
            if provider.stt_mode == "browser":
                self.state.status = "IDLE"
                await self.emit_state_change()
                await self.send_json({
                    "type": "error_toast",
                    "message": "Please type your request or allow mic access and speak.",
                })
                return
            if len(pcm_snapshot) < 3200 or compute_pcm_rms(pcm_snapshot) < 45:
                self.state.status = "IDLE"
                await self.emit_state_change()
                await self.send_json({
                    "type": "error_toast",
                    "message": "Didn't hear any speech — tap the mic and speak clearly.",
                })
                return
            # Auto-detect spoken language during briefing so Hindi spoken while header shows English isn't garbled
            raw_instruction, _detected_src = await self.transcribe_auto_resilient(pcm_bytes=pcm_snapshot)
            if not raw_instruction:
                raw_instruction = await self.transcribe_pcm_resilient(
                    pcm_bytes=pcm_snapshot,
                    language_code=self.state.source_lang,
                    mode="codemix",
                )

        if not raw_instruction or len(raw_instruction.strip()) < 2:
            self.state.status = "IDLE"
            await self.emit_state_change()
            await self.send_json({
                "type": "error_toast",
                "message": "Could not hear clearly. Try again or type below.",
            })
            return

        await self.send_json({
            "type": "brief_transcript",
            "text": raw_instruction,
            "lang": self.state.source_lang,
        })

        user_prompt = (
            f"User language: {LANGUAGE_NAMES.get(self.state.source_lang, self.state.source_lang)}\n"
            f"Target local language: {LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang)}\n"
            f'User instruction: "{raw_instruction}"'
        )
        brief_sys = BRIEFING_PARSER_SYSTEM_PROMPT.format(
            target_lang_name=LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang),
            target_lang=self.state.target_lang,
            language_slang_note=LANGUAGE_SLANG_NOTES.get(self.state.target_lang, ""),
        )
        parsed = await self.generate_json_resilient(
            system_prompt=brief_sys,
            user_prompt=user_prompt,
            temperature=0.25,
        )

        self.state.reset_mission()
        self.state.raw_instruction = raw_instruction
        self.state.objective = str(parsed.get("objective") or raw_instruction).strip()
        self.state.local_context_role = str(parsed.get("local_context_role") or "Local").strip()
        self.state.persona_hint = str(parsed.get("persona_hint") or "Anna").strip()
        self.state.hard_guardrails = [
            str(g).strip() for g in (parsed.get("hard_guardrails") or []) if str(g).strip()
        ]
        self.state.keyterms = [
            str(k).strip() for k in (parsed.get("keyterms") or []) if str(k).strip()
        ]

        opener_spoken = str(parsed.get("opener_spoken") or "").strip()
        opener_gloss = str(parsed.get("opener_gloss") or "").strip()
        if opener_spoken:
            opener_spoken, opener_gloss = await self._ensure_target_script(
                provider, opener_spoken, opener_gloss, self.state.target_lang
            )
            self.state.precomputed_opener = {
                "spoken_reply": opener_spoken,
                "english_gloss": opener_gloss,
                "active_probing_label": str(parsed.get("opener_probing_label") or "").strip(),
                "target_lang": self.state.target_lang,
            }

        raw_items = parsed.get("checklist") or []
        checklist: list[ChecklistItem] = []
        for idx, item in enumerate(raw_items[:5]):
            if not isinstance(item, dict):
                continue
            cid = str(item.get("id") or f"item_{idx + 1}").strip()
            label = str(item.get("label") or f"Check {idx + 1}").strip()
            intent = str(item.get("question_intent") or label).strip()
            checklist.append(ChecklistItem(id=cid, label=label, question_intent=intent))
        if not checklist:
            checklist.append(ChecklistItem(
                id="main_goal", label="Confirm main request",
                question_intent=self.state.objective,
            ))
        self.state.checklist = checklist
        self.state.add_transcript("user", raw_instruction, self.state.source_lang)
        self.state.last_latency_ms = int((time.perf_counter() - t0) * 1000)
        self.state.status = "IDLE"

        await self.send_json({
            "type": "brief_parsed",
            "objective": self.state.objective,
            "local_context_role": self.state.local_context_role,
            "persona_hint": self.state.persona_hint,
            "checklist": [c.model_dump() for c in self.state.checklist],
            "hard_guardrails": self.state.hard_guardrails,
            "keyterms": self.state.keyterms,
            "raw_instruction": raw_instruction,
            "latency_ms": self.state.last_latency_ms,
        })
        await self.emit_state_change("Brief ready")

    async def handle_start_proxy(self) -> None:
        if not self.state.objective:
            await self.send_json({"type": "error_toast", "message": "Please brief Saathi first."})
            return

        provider = self.get_provider()
        t0 = time.perf_counter()
        self.audio_buffer.clear()
        self._capturing_user_voice = False

        first_item = self.state.checklist[0]
        cached = self.state.precomputed_opener
        if cached and cached.get("target_lang") == self.state.target_lang and cached.get("spoken_reply"):
            res = cached
            self.state.precomputed_opener = None
        else:
            self.state.status = "THINKING"
            await self.emit_state_change(
                f"Preparing {LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang).split(' ')[0]} opener…"
            )
            sys_prompt = OPENER_SYSTEM_PROMPT.format(
                target_lang_name=LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang),
                target_lang=self.state.target_lang,
                persona_hint=self.state.persona_hint,
                local_context_role=self.state.local_context_role,
                raw_instruction=self.state.raw_instruction or self.state.objective,
                objective=self.state.objective,
                first_item_label=first_item.label,
                first_item_intent=first_item.question_intent,
                hard_guardrails=json.dumps(self.state.hard_guardrails),
                language_slang_note=LANGUAGE_SLANG_NOTES.get(self.state.target_lang, ""),
            )
            res = await self.generate_json_resilient(
                system_prompt=sys_prompt,
                user_prompt="Generate the warm opening turn now.",
                temperature=0.45,
            )

        spoken_reply = str(res.get("spoken_reply") or "").strip()
        english_gloss = str(res.get("english_gloss") or "").strip()
        if spoken_reply:
            spoken_reply, english_gloss = await self._ensure_target_script(
                provider, spoken_reply, english_gloss, self.state.target_lang
            )
        probing_label = str(res.get("active_probing_label") or f"Checking {first_item.label}…").strip()

        self.state.mark_probing(first_item.id, probing_label)
        entry = self.state.add_transcript("saathi", spoken_reply, self.state.target_lang, gloss=english_gloss)
        self.state.turn_count += 1

        await self.send_json({
            "type": "probing_update",
            "active_checklist_id": self.state.active_checklist_id,
            "active_probing_label": probing_label,
            "checklist": [c.model_dump() for c in self.state.checklist],
        })
        await self.send_json({"type": "transcript_line", "entry": entry.model_dump()})

        self.state.status = "AGENT_SPEAKING"
        await self.emit_state_change(
            f"Speaking {self.state.target_lang.split('-')[0].upper()} with {self.state.local_context_role}…"
        )
        await self.stream_speech(spoken_reply, self.state.target_lang, "proxy", t0)

        self.audio_buffer.clear()
        self.state.status = "LISTENING_TO_LOCAL"
        await self.emit_state_change(f"Listening to {self.state.local_context_role}…")

    def _looks_like_echo(self, utterance: str) -> bool:
        """Detect if captured audio is a multi-word echo of Saathi's immediately previous TTS turn."""
        norm_in = " ".join(utterance.lower().split())
        if len(norm_in) < 12:
            # Never swallow genuine crisp short answers ("₹120", "UPI", "Haan bhaiya")
            return False
        last_saathi = next(
            (h.text for h in reversed(self.state.conversation_history) if h.speaker == "saathi"),
            "",
        )
        if not last_saathi:
            return False
        norm_last = " ".join(last_saathi.lower().split())
        if norm_in in norm_last:
            return True
        return difflib.SequenceMatcher(None, norm_in, norm_last).ratio() >= 0.72

    async def _ensure_target_script(
        self,
        provider: BaseVoiceProvider,
        spoken_reply: str,
        english_gloss: str,
        target_lang: str,
    ) -> tuple[str, str]:
        """Guarantee spoken_reply matches target_lang script (e.g., never Hindi Devanagari for en-IN)."""
        if not spoken_reply or not _has_wrong_script(spoken_reply, target_lang):
            return spoken_reply, english_gloss
        logger.warning(
            "Script mismatch detected for target=%s in %r; repairing cleanly",
            target_lang,
            spoken_reply[:60],
        )
        if target_lang == "en-IN" and english_gloss and not _has_wrong_script(english_gloss, "en-IN"):
            return english_gloss, english_gloss
        lang_name = LANGUAGE_NAMES.get(target_lang, target_lang)
        try:
            fix = await self.generate_json_resilient(
                system_prompt=(
                    f"Translate/rewrite this conversational line strictly into {lang_name} ({target_lang}) "
                    "in its natural spoken script ONLY. "
                    + ("Use pure English ASCII characters ONLY. " if target_lang == "en-IN" else "")
                    + 'Return ONLY JSON: {"spoken_reply": "...", "english_gloss": "..."}'
                ),
                user_prompt=f'Line to rewrite: "{spoken_reply}" (meaning: "{english_gloss}")',
                temperature=0.1,
            )
            fixed = str(fix.get("spoken_reply") or "").strip()
            fixed_gloss = str(fix.get("english_gloss") or english_gloss).strip()
            if fixed and not _has_wrong_script(fixed, target_lang):
                return fixed, fixed_gloss
        except Exception as exc:
            logger.debug("Script repair failed: %s", exc)
        if target_lang == "en-IN" and english_gloss:
            return english_gloss, english_gloss
        return spoken_reply, english_gloss

    async def handle_end_local_turn(self, text_override: Optional[str] = None) -> None:
        if self.state.status in ("IDLE", "NEEDS_USER_CALL", "TAKEAWAY_READY"):
            return

        provider = self.get_provider()
        t0 = time.perf_counter()
        pcm_snapshot = bytes(self.audio_buffer)
        self.audio_buffer.clear()

        local_text = (text_override or "").strip()
        if not local_text:
            if provider.stt_mode == "browser":
                self.state.status = "LISTENING_TO_LOCAL"
                await self.emit_state_change(f"Listening to {self.state.local_context_role}…")
                return
            if len(pcm_snapshot) < 3200 or compute_pcm_rms(pcm_snapshot) < 45:
                self.state.status = "LISTENING_TO_LOCAL"
                await self.emit_state_change(f"Listening to {self.state.local_context_role}…")
                return
            self.state.status = "THINKING"
            await self.emit_state_change("Understanding response…")
            local_text = await self.transcribe_pcm_resilient(
                pcm_bytes=pcm_snapshot,
                language_code=self.state.target_lang,
                keyterms=self.state.keyterms,
                mode="codemix",
            )
            if local_text and self._looks_like_echo(local_text):
                logger.info("Ignoring probable speaker echo: %r", local_text)
                self.state.status = "LISTENING_TO_LOCAL"
                await self.emit_state_change(f"Listening to {self.state.local_context_role}…")
                return
        else:
            self.state.status = "THINKING"
            await self.emit_state_change("Thinking…")

        if not local_text or len(local_text.strip()) < 2:
            if not text_override and len(pcm_snapshot) >= 4800 and compute_pcm_rms(pcm_snapshot) >= 90 and self.state.consecutive_unclear < 2:
                self.state.consecutive_unclear += 1
                retry_line = DIGITAL_RETRY_PROMPTS.get(
                    self.state.target_lang,
                    "Sorry, I didn't catch that — could you please repeat?",
                )
                self.state.status = "AGENT_SPEAKING"
                await self.emit_state_change(f"Asking {self.state.local_context_role} to repeat…")
                await self.stream_speech(retry_line, self.state.target_lang, "proxy", t0)
                self.audio_buffer.clear()
            self.state.status = "LISTENING_TO_LOCAL"
            await self.emit_state_change(f"Listening to {self.state.local_context_role}…")
            return

        history_lines = []
        previously_asked = []
        for h in self.state.conversation_history[-10:]:
            who = "Saathi" if h.speaker == "saathi" else ("Local" if h.speaker == "local" else "User")
            line = f"{who}: {h.text}" + (f" ({h.gloss})" if h.gloss else "")
            history_lines.append(line)
            if h.speaker == "saathi":
                previously_asked.append(f"- {h.text}" + (f" [{h.gloss}]" if h.gloss else ""))

        sys_prompt = PROXY_TURN_SYSTEM_PROMPT.format(
            target_lang_name=LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang),
            target_lang=self.state.target_lang,
            source_lang_name=LANGUAGE_NAMES.get(self.state.source_lang, self.state.source_lang),
            source_lang=self.state.source_lang,
            raw_instruction=self.state.raw_instruction or self.state.objective,
            objective=self.state.objective,
            local_context_role=self.state.local_context_role,
            persona_hint=self.state.persona_hint,
            hard_guardrails=json.dumps(self.state.hard_guardrails),
            checklist_json=json.dumps([c.model_dump() for c in self.state.checklist], ensure_ascii=False),
            collected_facts_json=json.dumps(self.state.collected_facts, ensure_ascii=False),
            previously_asked_text="\n".join(previously_asked[-8:]) or "(none yet)",
            history_text="\n".join(history_lines) or "(just started)",
            local_utterance=local_text,
            consecutive_unclear=self.state.consecutive_unclear,
            language_slang_note=LANGUAGE_SLANG_NOTES.get(self.state.target_lang, ""),
        )

        decision = await self.generate_json_resilient(
            system_prompt=sys_prompt,
            user_prompt=(
                f'Local said: "{local_text}". '
                "Respond spontaneously and logically like a real local friend — answer any question they asked first, "
                "negotiate or follow up naturally, and advance the goal smoothly."
            ),
            temperature=0.35,
        )

        local_gloss = str(decision.get("local_speaker_gloss") or "").strip()
        local_entry = self.state.add_transcript("local", local_text, self.state.target_lang, gloss=local_gloss)
        await self.send_json({"type": "transcript_line", "entry": local_entry.model_dump()})

        is_unclear = bool(decision.get("unclear_audio"))
        # Never corrupt collected_facts when audio was flagged unclear
        updated_raw = [] if is_unclear else (decision.get("updated_facts") or [])
        changed_items = self.state.apply_fact_updates(updated_raw)

        if is_unclear and self.state.consecutive_unclear == 0:
            self.state.consecutive_unclear += 1
        else:
            is_unclear = False
            self.state.consecutive_unclear = 0

        # Never loop >2 real attempts on any unanswered item — gracefully retire exhausted items
        retired_items = [] if is_unclear else self.state.retire_exhausted_probing(max_attempts=2)
        for item in changed_items + retired_items:
            await self.send_json({"type": "fact_verified", "item": item.model_dump()})

        next_action = str(decision.get("next_action") or "CONTINUE").upper()
        violated = decision.get("violated_guardrail")
        if violated and str(violated).lower() not in ("null", "none", ""):
            next_action = "ASK_USER_APPROVAL"

        if next_action == "CONTINUE" and self.state.all_verified():
            next_action = "COMPLETE"

        next_item_obj = decision.get("next_checklist_item") or {}
        next_cid = next_item_obj.get("id") if isinstance(next_item_obj, dict) else None
        next_label = next_item_obj.get("label") if isinstance(next_item_obj, dict) else None
        pending = sorted(self.state.pending_items(), key=lambda c: c.attempts)
        pending_ids = {p.id for p in pending}

        # Prevent LLM from re-selecting an already verified or exhausted item
        if next_action == "CONTINUE":
            if not pending:
                next_action = "COMPLETE"
            elif is_unclear and self.state.active_checklist_id in pending_ids:
                next_cid = self.state.active_checklist_id
                next_label = self.state.active_probing_label or f"Checking {pending[0].label}…"
            elif not next_cid or next_cid not in pending_ids:
                next_cid = pending[0].id
                next_label = f"Checking {pending[0].label}…"

        spoken_reply = str(decision.get("spoken_reply") or "").strip()
        english_gloss = str(decision.get("english_gloss") or "").strip()
        inline_takeaway = decision.get("takeaway") if isinstance(decision.get("takeaway"), dict) else None

        # Exact duplicate guard: only rephrase if practically identical verbatim (>0.88 similarity)
        if spoken_reply and previously_asked and next_action == "CONTINUE":
            for prev in previously_asked[-4:]:
                prev_clean = prev.lstrip("- ").split("[")[0].strip()
                ratio = difflib.SequenceMatcher(None, spoken_reply.lower(), prev_clean.lower()).ratio()
                if ratio > 0.88:
                    spoken_reply = ""
                    break

        if next_action == "CONTINUE" and not spoken_reply:
            target_item = next((c for c in pending if c.id == next_cid), pending[0] if pending else None)
            if target_item:
                quick = await self.generate_json_resilient(
                    system_prompt=REPHRASE_TURN_PROMPT.format(
                        target_lang_name=LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang),
                        target_lang=self.state.target_lang,
                        persona_hint=self.state.persona_hint,
                        local_context_role=self.state.local_context_role,
                        language_slang_note=LANGUAGE_SLANG_NOTES.get(self.state.target_lang, ""),
                        objective=self.state.objective,
                        collected_facts_json=json.dumps(self.state.collected_facts, ensure_ascii=False),
                        history_text="\n".join(history_lines) or "(just started)",
                        previously_asked_text="\n".join(previously_asked[-8:]) or "(none yet)",
                        local_utterance=local_text,
                        target_item_label=target_item.label,
                        target_item_intent=target_item.question_intent,
                    ),
                    user_prompt="Give a fresh, logical, natural reply now.",
                    temperature=0.35,
                )
                spoken_reply = str(quick.get("spoken_reply") or "").strip()
                english_gloss = str(quick.get("english_gloss") or english_gloss).strip()

        if spoken_reply:
            spoken_reply, english_gloss = await self._ensure_target_script(
                provider, spoken_reply, english_gloss, self.state.target_lang
            )

        if next_action == "ASK_USER_APPROVAL":
            conflict = str(violated or "Needs your decision").strip()
            rec_counter = decision.get("recommended_counter")
            spoken_prompt = str(decision.get("approval_spoken_prompt") or "").strip() or None
            self.state.pending_approval = ApprovalContext(
                conflict_summary=conflict,
                guardrail_violated=conflict,
                local_statement=local_gloss or local_text,
                recommended_counter=str(rec_counter).strip() if rec_counter else None,
                spoken_prompt=spoken_prompt,
            )
            if spoken_reply:
                entry = self.state.add_transcript("saathi", spoken_reply, self.state.target_lang, gloss=english_gloss)
                await self.send_json({"type": "transcript_line", "entry": entry.model_dump()})
                self.state.status = "AGENT_SPEAKING"
                await self.emit_state_change("Asking local to hold…")
                await self.stream_speech(spoken_reply, self.state.target_lang, "proxy", t0)

            self.audio_buffer.clear()
            self.state.status = "NEEDS_USER_CALL"
            await self.send_json({
                "type": "approval_required",
                "approval": self.state.pending_approval.model_dump(),
                "checklist": [c.model_dump() for c in self.state.checklist],
            })
            await self.emit_state_change("Needs your quick decision")
            if spoken_prompt:
                # Immediately tell the user verbally in their own language (non-blocking)
                await self.stream_speech(
                    spoken_prompt,
                    self.state.source_lang,
                    "approval_prompt",
                    time.perf_counter(),
                    wait_for_playback=False,
                )
            return

        if next_action == "COMPLETE" or self.state.turn_count >= 5:
            # Never utter a trailing question right before cutting off on max turn cap
            if next_action != "COMPLETE":
                spoken_reply = _PROXY_CLOSING_LINES.get(
                    self.state.target_lang,
                    "Got everything I need, thanks so much for helping!",
                )
                english_gloss = "Got everything I need, thanks!"
            self.state.mark_probing(None, None)
            await self.send_json({
                "type": "probing_update",
                "active_checklist_id": None,
                "active_probing_label": None,
                "checklist": [c.model_dump() for c in self.state.checklist],
            })
            if spoken_reply:
                entry = self.state.add_transcript("saathi", spoken_reply, self.state.target_lang, gloss=english_gloss)
                await self.send_json({"type": "transcript_line", "entry": entry.model_dump()})
                self.state.status = "AGENT_SPEAKING"
                await self.emit_state_change("Wrapping up with local…")
                await self.stream_speech(spoken_reply, self.state.target_lang, "proxy", t0, wait_for_playback=True)
            await self.handle_debrief(t0=time.perf_counter(), precomputed_takeaway=inline_takeaway)
            return

        # CONTINUE
        self.state.mark_probing(next_cid, next_label, count_attempt=not is_unclear)
        self.state.turn_count += 1
        entry = self.state.add_transcript("saathi", spoken_reply, self.state.target_lang, gloss=english_gloss)
        await self.send_json({
            "type": "probing_update",
            "active_checklist_id": self.state.active_checklist_id,
            "active_probing_label": self.state.active_probing_label,
            "checklist": [c.model_dump() for c in self.state.checklist],
        })
        await self.send_json({"type": "transcript_line", "entry": entry.model_dump()})
        self.state.status = "AGENT_SPEAKING"
        await self.emit_state_change(
            f"Speaking {self.state.target_lang.split('-')[0].upper()} with {self.state.local_context_role}…"
        )
        await self.stream_speech(spoken_reply, self.state.target_lang, "proxy", t0)
        self.audio_buffer.clear()
        self.state.status = "LISTENING_TO_LOCAL"
        await self.emit_state_change(f"Listening to {self.state.local_context_role}…")

    async def handle_user_decision(self, decision: str, note: Optional[str] = None) -> None:
        provider = self.get_provider()
        t0 = time.perf_counter()
        self._capturing_user_voice = False
        pcm_snapshot = bytes(self.audio_buffer)
        self.audio_buffer.clear()

        approval = self.state.pending_approval

        resolved_note = (note or "").strip()
        if decision == "voice" and not resolved_note:
            if len(pcm_snapshot) >= 3200 and compute_pcm_rms(pcm_snapshot) >= 45 and provider.stt_mode != "browser":
                resolved_note = await self.transcribe_pcm_resilient(
                    pcm_bytes=pcm_snapshot,
                    language_code=self.state.source_lang,
                    keyterms=self.state.keyterms,
                    mode="codemix",
                )
            if not resolved_note:
                # Didn't hear voice decision clearly — restore modal smoothly
                if approval:
                    self.state.status = "NEEDS_USER_CALL"
                    await self.send_json({
                        "type": "approval_required",
                        "approval": approval.model_dump(),
                        "checklist": [c.model_dump() for c in self.state.checklist],
                    })
                await self.send_json({
                    "type": "error_toast",
                    "message": "Didn't catch your voice — tap a button or hold to speak again.",
                })
                return

        self.state.pending_approval = None
        conflict_text = approval.conflict_summary if approval else "User decision required"
        self.state.record_user_override(decision, conflict_text, resolved_note)
        self.state.add_transcript(
            "user",
            f"[{decision.upper()}] {resolved_note or approval.local_statement if approval else decision}",
            self.state.source_lang,
        )

        self.state.status = "THINKING"
        await self.emit_state_change("Relaying your decision…")

        history_lines = [
            f"{'Saathi' if h.speaker == 'saathi' else ('Local' if h.speaker == 'local' else 'User')}: {h.text}"
            + (f" ({h.gloss})" if h.gloss else "")
            for h in self.state.conversation_history[-8:]
        ]
        pending_json = json.dumps([c.model_dump() for c in self.state.pending_items()], ensure_ascii=False)
        sys_prompt = USER_DECISION_FOLLOWUP_PROMPT.format(
            target_lang_name=LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang),
            target_lang=self.state.target_lang,
            source_lang_name=LANGUAGE_NAMES.get(self.state.source_lang, self.state.source_lang),
            objective=self.state.objective,
            local_context_role=self.state.local_context_role,
            persona_hint=self.state.persona_hint,
            language_slang_note=LANGUAGE_SLANG_NOTES.get(self.state.target_lang, ""),
            conflict_summary=conflict_text,
            decision_action=decision,
            decision_note=resolved_note or "",
            pending_items_json=pending_json,
            history_text="\n".join(history_lines) or "(none)",
        )
        res = await self.generate_json_resilient(sys_prompt, "Respond to the local person with the user's decision.", 0.3)

        fact_update = res.get("fact_update")
        if isinstance(fact_update, dict) and fact_update.get("value"):
            for item in self.state.apply_fact_updates([fact_update]):
                await self.send_json({"type": "fact_verified", "item": item.model_dump()})

        spoken_reply = str(res.get("spoken_reply") or "").strip()
        english_gloss = str(res.get("english_gloss") or "").strip()
        if spoken_reply:
            spoken_reply, english_gloss = await self._ensure_target_script(
                provider, spoken_reply, english_gloss, self.state.target_lang
            )
        next_action = str(res.get("next_action") or "CONTINUE").upper()
        inline_takeaway = res.get("takeaway") if isinstance(res.get("takeaway"), dict) else None
        if decision.lower() in ("decline", "cancel"):
            next_action = "COMPLETE"
        elif decision.lower() == "counter":
            # A counter-offer always requires hearing the local person's response
            next_action = "CONTINUE"

        if spoken_reply:
            entry = self.state.add_transcript("saathi", spoken_reply, self.state.target_lang, gloss=english_gloss)
            await self.send_json({"type": "transcript_line", "entry": entry.model_dump()})
            self.state.status = "AGENT_SPEAKING"
            await self.emit_state_change(f"Speaking {self.state.target_lang.split('-')[0].upper()}…")
            await self.stream_speech(spoken_reply, self.state.target_lang, "proxy", t0, wait_for_playback=True)

        if next_action == "COMPLETE" or (decision.lower() != "counter" and self.state.all_verified()):
            await self.handle_debrief(t0=time.perf_counter(), precomputed_takeaway=inline_takeaway)
            return

        next_item = res.get("next_checklist_item") or {}
        next_cid = next_item.get("id") if isinstance(next_item, dict) else None
        next_label = next_item.get("label") if isinstance(next_item, dict) else None
        pending = sorted(self.state.pending_items(), key=lambda c: c.attempts)
        if not pending and decision.lower() == "counter":
            cid = f"counter_{len(self.state.checklist) + 1}"
            c_item = ChecklistItem(
                id=cid,
                label="Counter Agreement",
                question_intent=resolved_note or "Confirm buddy's counter-offer",
                status="probing",
            )
            self.state.checklist.append(c_item)
            pending = [c_item]
        if not pending:
            await self.handle_debrief(t0=time.perf_counter(), precomputed_takeaway=inline_takeaway)
            return
        if not next_cid or next_cid not in {p.id for p in pending}:
            next_cid = pending[0].id
            next_label = f"Checking {pending[0].label}…"
        self.state.mark_probing(next_cid, next_label)
        await self.send_json({
            "type": "probing_update",
            "active_checklist_id": self.state.active_checklist_id,
            "active_probing_label": self.state.active_probing_label,
            "checklist": [c.model_dump() for c in self.state.checklist],
        })
        self.audio_buffer.clear()
        self.state.status = "LISTENING_TO_LOCAL"
        await self.emit_state_change(f"Listening to {self.state.local_context_role}…")

    async def handle_user_stepin(self, text_override: Optional[str] = None) -> None:
        """Let the primary user speak/type a live instruction mid-conversation in source_lang."""
        provider = self.get_provider()
        t0 = time.perf_counter()
        self._capturing_user_voice = False
        pcm_snapshot = bytes(self.audio_buffer)
        self.audio_buffer.clear()

        user_text = (text_override or "").strip()
        if not user_text:
            if len(pcm_snapshot) >= 3200 and compute_pcm_rms(pcm_snapshot) >= 45 and provider.stt_mode != "browser":
                self.state.status = "THINKING"
                await self.emit_state_change("Understanding your instruction…")
                user_text = await self.transcribe_pcm_resilient(
                    pcm_bytes=pcm_snapshot,
                    language_code=self.state.source_lang,
                    keyterms=self.state.keyterms,
                    mode="codemix",
                )
        if not user_text or len(user_text.strip()) < 2:
            self.state.status = "LISTENING_TO_LOCAL"
            await self.emit_state_change(f"Listening to {self.state.local_context_role}…")
            return

        self.state.status = "THINKING"
        await self.emit_state_change("Pivoting on your instruction…")
        self.state.add_transcript("user", user_text, self.state.source_lang)

        history_lines = [
            f"{'Saathi' if h.speaker == 'saathi' else ('Local' if h.speaker == 'local' else 'User')}: {h.text}"
            + (f" ({h.gloss})" if h.gloss else "")
            for h in self.state.conversation_history[-8:]
        ]

        sys_prompt = STEP_IN_PROMPT.format(
            objective=self.state.objective,
            local_context_role=self.state.local_context_role,
            persona_hint=self.state.persona_hint,
            target_lang_name=LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang),
            target_lang=self.state.target_lang,
            language_slang_note=LANGUAGE_SLANG_NOTES.get(self.state.target_lang, ""),
            collected_facts_json=json.dumps(self.state.collected_facts, ensure_ascii=False),
            history_text="\n".join(history_lines) or "(just started)",
            source_lang_name=LANGUAGE_NAMES.get(self.state.source_lang, self.state.source_lang),
            user_instruction=user_text,
        )
        res = await self.generate_json_resilient(sys_prompt, "Apply the buddy's live instruction.", 0.3)

        spoken_reply = str(res.get("spoken_reply") or "").strip()
        english_gloss = str(res.get("english_gloss") or "").strip()
        if spoken_reply:
            spoken_reply, english_gloss = await self._ensure_target_script(
                provider, spoken_reply, english_gloss, self.state.target_lang
            )
        next_action = str(res.get("next_action") or "CONTINUE").upper()
        inline_takeaway = res.get("takeaway") if isinstance(res.get("takeaway"), dict) else None

        new_label = str(res.get("new_item_label") or "").strip()
        new_intent = str(res.get("new_item_intent") or user_text).strip()
        if next_action == "CONTINUE" and new_label:
            nid = f"stepin_{len(self.state.checklist) + 1}"
            self.state.checklist.append(
                ChecklistItem(id=nid, label=new_label[:48], question_intent=new_intent, status="probing")
            )
            self.state.mark_probing(nid, f"Asking: {new_label}…")
            await self.send_json({
                "type": "probing_update",
                "active_checklist_id": nid,
                "active_probing_label": f"Asking: {new_label}…",
                "checklist": [c.model_dump() for c in self.state.checklist],
            })

        if spoken_reply:
            entry = self.state.add_transcript("saathi", spoken_reply, self.state.target_lang, gloss=english_gloss)
            await self.send_json({"type": "transcript_line", "entry": entry.model_dump()})
            self.state.status = "AGENT_SPEAKING"
            await self.emit_state_change(f"Speaking {self.state.target_lang.split('-')[0].upper()}…")
            await self.stream_speech(spoken_reply, self.state.target_lang, "proxy", t0, wait_for_playback=True)

        if next_action == "COMPLETE":
            await self.handle_debrief(t0=time.perf_counter(), precomputed_takeaway=inline_takeaway)
            return

        self.audio_buffer.clear()
        self.state.status = "LISTENING_TO_LOCAL"
        await self.emit_state_change(f"Listening to {self.state.local_context_role}…")

    async def handle_debrief(
        self,
        t0: Optional[float] = None,
        precomputed_takeaway: Optional[dict] = None,
    ) -> None:
        provider = self.get_provider()
        start_ts = t0 or time.perf_counter()

        res = precomputed_takeaway
        if not (isinstance(res, dict) and str(res.get("spoken_summary") or "").strip()):
            self.state.status = "WRAPPING_UP"
            await self.emit_state_change("Summarizing everything for you…")

            history_lines = []
            for h in self.state.conversation_history:
                who = "Saathi" if h.speaker == "saathi" else ("Local" if h.speaker == "local" else "User")
                line = f"{who}: {h.text}" + (f" ({h.gloss})" if h.gloss else "")
                history_lines.append(line)

            sys_prompt = DEBRIEF_SYSTEM_PROMPT.format(
                source_lang_name=LANGUAGE_NAMES.get(self.state.source_lang, self.state.source_lang),
                source_lang=self.state.source_lang,
                local_context_role=self.state.local_context_role,
                objective=self.state.objective,
                collected_facts_json=json.dumps(self.state.collected_facts, ensure_ascii=False),
                history_text="\n".join(history_lines) or "(no local dialogue yet)",
            )
            res = await self.generate_json_resilient(sys_prompt, "Create the friendly debrief takeaway now.", 0.3)

        last_local_quote = next(
            (h.text for h in reversed(self.state.conversation_history) if h.speaker == "local"),
            None,
        )
        facts = [
            TakeawayFact(
                label=str(f.get("label") or "Detail"),
                value=str(f.get("value") or ""),
                highlight=bool(f.get("highlight")),
                original_quote=str(f.get("original_quote") or "").strip() or last_local_quote,
            )
            for f in (res.get("takeaway_facts") or []) if isinstance(f, dict) and f.get("value")
        ] or [
            TakeawayFact(label=k, value=v, highlight=True, original_quote=last_local_quote)
            for k, v in self.state.collected_facts.items()
        ]

        takeaway = TakeawayData(
            headline=str(res.get("headline") or "Conversation Summary").strip(),
            spoken_summary=str(res.get("spoken_summary") or "I spoke with them and gathered all the details.").strip(),
            takeaway_facts=facts,
            action_advice=str(res.get("action_advice") or "").strip() or None,
        )
        self.state.takeaway = takeaway
        self.state.status = "TAKEAWAY_READY"

        await self.send_json({
            "type": "takeaway_ready",
            "takeaway": takeaway.model_dump(),
            "checklist": [c.model_dump() for c in self.state.checklist],
            "conversation_history": [h.model_dump() for h in self.state.conversation_history],
        })
        await self.emit_state_change("Takeaway ready")

        if takeaway.spoken_summary:
            await self.stream_speech(
                takeaway.spoken_summary,
                self.state.source_lang,
                "debrief",
                start_ts,
                wait_for_playback=False,
            )

    async def handle_followup(self, followup_text: str) -> None:
        provider = self.get_provider()
        t0 = time.perf_counter()
        new_id = f"followup_{len(self.state.checklist) + 1}"
        item = ChecklistItem(id=new_id, label=followup_text[:48], question_intent=followup_text, status="probing")
        self.state.checklist.append(item)
        self.state.objective = f"{self.state.objective} | Follow-up: {followup_text}"
        self.state.takeaway = None
        self.state.mark_probing(new_id, f"Asking: {followup_text[:36]}…")
        self.state.add_transcript("user", followup_text, self.state.source_lang)

        self.state.status = "THINKING"
        await self.emit_state_change("Preparing follow-up…")

        sys_prompt = OPENER_SYSTEM_PROMPT.format(
            target_lang_name=LANGUAGE_NAMES.get(self.state.target_lang, self.state.target_lang),
            target_lang=self.state.target_lang,
            persona_hint=self.state.persona_hint,
            local_context_role=self.state.local_context_role,
            objective=self.state.objective,
            first_item_label=item.label,
            first_item_intent=item.question_intent,
            hard_guardrails=json.dumps(self.state.hard_guardrails),
            language_slang_note=LANGUAGE_SLANG_NOTES.get(self.state.target_lang, ""),
        )
        res = await self.generate_json_resilient(
            system_prompt=sys_prompt,
            user_prompt=(
                f"You are already mid-conversation with the {self.state.local_context_role}. "
                f"Ask this follow-up naturally in one short sentence: {followup_text}"
            ),
            temperature=0.3,
        )

        spoken_reply = str(res.get("spoken_reply") or "").strip()
        english_gloss = str(res.get("english_gloss") or "").strip()
        if spoken_reply:
            spoken_reply, english_gloss = await self._ensure_target_script(
                provider, spoken_reply, english_gloss, self.state.target_lang
            )
        probing_label = str(res.get("active_probing_label") or f"Checking {item.label}…").strip()
        self.state.mark_probing(new_id, probing_label)

        await self.send_json({
            "type": "probing_update",
            "active_checklist_id": new_id,
            "active_probing_label": probing_label,
            "checklist": [c.model_dump() for c in self.state.checklist],
        })
        entry = self.state.add_transcript("saathi", spoken_reply, self.state.target_lang, gloss=english_gloss)
        await self.send_json({"type": "transcript_line", "entry": entry.model_dump()})

        self.state.status = "AGENT_SPEAKING"
        await self.emit_state_change(
            f"Speaking {self.state.target_lang.split('-')[0].upper()} with {self.state.local_context_role}…"
        )
        await self.stream_speech(spoken_reply, self.state.target_lang, "proxy", t0)
        self.audio_buffer.clear()
        self.state.status = "LISTENING_TO_LOCAL"
        await self.emit_state_change(f"Listening to {self.state.local_context_role}…")


    async def handle_digital_start_listening(self, preset_category: Optional[str] = None, speak_prompt: bool = False) -> None:
        """Begin auto-language intake listening (optionally speaking warm prompt first)."""
        self.digital.reset(keep_preview_lang=True)
        if preset_category and preset_category in DIGITAL_CATEGORIES:
            self.digital.category_id = preset_category  # type: ignore
        self.audio_buffer.clear()

        if speak_prompt and preset_category and preset_category in DIGITAL_CATEGORIES:
            lang = self.digital.preview_lang or "te-IN"
            cat = DIGITAL_CATEGORIES[preset_category]
            prompt_text = cat.get("card_prompt", {}).get(lang) or cat.get("spoken_labels", {}).get(lang, "")
            if prompt_text:
                self.digital.status = "DIGITAL_SPEAKING"
                await self.send_json({
                    "type": "digital_state",
                    "digital_status": "DIGITAL_SPEAKING",
                    "preset_category": preset_category,
                })
                await self.stream_speech(prompt_text, lang, "digital_category_prompt", time.perf_counter())

        self.audio_buffer.clear()
        self.digital.status = "DIGITAL_LISTENING"
        await self.send_json({
            "type": "digital_state",
            "digital_status": "DIGITAL_LISTENING",
            "preset_category": preset_category,
        })

    async def handle_digital_end_intake(self, text_override: Optional[str] = None) -> None:
        """Process first spoken input: auto-detect language + classify + first question."""
        provider = self.get_provider()
        t0 = time.perf_counter()
        pcm_snapshot = bytes(self.audio_buffer)
        self.audio_buffer.clear()

        text = (text_override or "").strip()
        stt_lang_hint = ""

        if not text:
            if provider.stt_mode == "browser":
                await self.send_json({"type": "error_toast", "message": "Please speak your request."})
                self.digital.status = "DIGITAL_IDLE"
                await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_IDLE"})
                return
            logger.info(
                "Digital intake STT: bytes=%d rms=%.1f",
                len(pcm_snapshot),
                compute_pcm_rms(pcm_snapshot),
            )
            text, stt_lang_hint = await self.transcribe_auto_resilient(pcm_snapshot)
            if not text:
                await self.send_json({"type": "error_toast", "message": "Didn't hear speech clearly. Try again."})
                self.digital.status = "DIGITAL_IDLE"
                await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_IDLE"})
                return

        self.digital.status = "DIGITAL_THINKING"
        await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_THINKING"})

        preset_cat = self.digital.category_id or "null"
        sys_prompt = DIGITAL_INTAKE_SYSTEM_PROMPT.format(
            stt_lang_hint=stt_lang_hint or "auto",
            user_text=text,
            preset_category=f'"{preset_cat}"' if self.digital.category_id else "null",
        )
        res = await self.generate_json_resilient(sys_prompt, f'User said: "{text}"', temperature=0.2)

        detected_lang = str(res.get("detected_lang") or stt_lang_hint or "en-IN").strip()
        if detected_lang not in {"te-IN", "hi-IN", "ta-IN", "kn-IN", "en-IN"}:
            detected_lang = "en-IN"
        category_id = str(res.get("category_id") or self.digital.category_id or "pothole").strip()
        if category_id not in DIGITAL_CATEGORIES:
            category_id = "pothole"

        self.digital.detected_lang = detected_lang
        self.digital.language_locked = True
        self.digital.category_id = category_id  # type: ignore

        for slot_id, key in [("issue", "issue_value"), ("location", "location_value"), ("duration", "duration_value")]:
            val = str(res.get(key) or "").strip()
            if val and val.lower() != "null":
                self.digital.set_slot_verified(slot_id, val)

        self.digital.add_history("user", text, detected_lang)
        self.digital.question_count += 1

        asking_slot = str(res.get("asking_slot") or "location").strip()
        self.digital.mark_slot_asking(asking_slot)

        spoken_q = str(res.get("spoken_question") or "").strip()
        q_gloss = str(res.get("question_english_gloss") or "").strip()
        if spoken_q:
            spoken_q, q_gloss = await self._ensure_target_script(
                provider, spoken_q, q_gloss, detected_lang
            )

        if spoken_q:
            self.digital.add_history("saathi", spoken_q, detected_lang, english_gloss=q_gloss)

        self.digital.status = "DIGITAL_SPEAKING" if spoken_q else "DIGITAL_QUESTIONING"
        self.digital.last_latency_ms = int((time.perf_counter() - t0) * 1000)
        category_meta = DIGITAL_CATEGORIES.get(category_id, {})

        await self.send_json({
            "type": "digital_intake_response",
            "digital_status": self.digital.status,
            "detected_lang": detected_lang,
            "category_id": category_id,
            "category_meta": category_meta,
            "slots": [s.model_dump() for s in self.digital.slots],
            "asking_slot": asking_slot,
            "spoken_question": spoken_q,
            "question_english_gloss": q_gloss,
            "user_text": text,
            "history": [h.model_dump() for h in self.digital.history],
            "latency_ms": self.digital.last_latency_ms,
        })

        if spoken_q:
            self.digital.status = "DIGITAL_SPEAKING"
            await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_SPEAKING"})
            await self.stream_speech(spoken_q, detected_lang, "digital_question", t0)
            self.digital.status = "DIGITAL_QUESTIONING"
            self.audio_buffer.clear()
            await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_QUESTIONING"})

    async def handle_digital_slot_turn(self, text_override: Optional[str] = None) -> None:
        """Process subsequent slot-filling turns."""
        provider = self.get_provider()
        t0 = time.perf_counter()
        pcm_snapshot = bytes(self.audio_buffer)
        self.audio_buffer.clear()

        detected_lang = self.digital.detected_lang or "en-IN"
        text = (text_override or "").strip()
        if not text:
            if provider.stt_mode == "browser":
                return
            text = await self.transcribe_pcm_resilient(pcm_snapshot, detected_lang, mode="codemix")
            if not text:
                retry_line = DIGITAL_RETRY_PROMPTS.get(detected_lang, DIGITAL_RETRY_PROMPTS["en-IN"])
                self.digital.status = "DIGITAL_SPEAKING"
                await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_SPEAKING"})
                await self.stream_speech(retry_line, detected_lang, "digital_slot_retry", t0)
                self.digital.status = "DIGITAL_QUESTIONING"
                self.audio_buffer.clear()
                await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_QUESTIONING"})
                return

        self.digital.add_history("user", text, detected_lang)
        self.digital.status = "DIGITAL_THINKING"
        await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_THINKING"})

        history_lines = [
            f"{'Saathi' if h.speaker == 'saathi' else 'User'}: {h.text}"
            + (f" ({h.english_gloss})" if h.english_gloss else "")
            for h in self.digital.history[-8:]
        ]
        category_id = self.digital.category_id or "pothole"
        cat = DIGITAL_CATEGORIES.get(category_id, {})
        lang_name = DIGITAL_LANG_NAMES.get(detected_lang, detected_lang)

        sys_prompt = DIGITAL_SLOT_TURN_PROMPT.format(
            lang_name=lang_name,
            detected_lang=detected_lang,
            category_title=cat.get("form_category", cat.get("title", category_id)),
            department=cat.get("department", "Government Dept"),
            question_count=self.digital.question_count,
            has_photo=bool(self.digital.attached_photo_name),
            photo_offered=self.digital.photo_offered,
            slots_json=json.dumps(self.digital.slots_dict(), ensure_ascii=False),
            history_text="\n".join(history_lines) or "(just started)",
            user_text=text,
        )
        res = await self.generate_json_resilient(sys_prompt, f'User replied: "{text}"', temperature=0.3)

        updates = res.get("updated_slots") or {}
        for slot_id in ("issue", "location", "duration"):
            val = str(updates.get(slot_id) or "").strip()
            if val and val.lower() not in ("null", "none", ""):
                self.digital.set_slot_verified(slot_id, val)

        photo_slot = self.digital.get_slot("photo")
        currently_asking_photo = bool(photo_slot and photo_slot.status == "asking")
        wants_photo = not self.digital.attached_photo_name and _wants_photo_upload(
            text, asking_photo=currently_asking_photo or self.digital.photo_offered
        )
        declines_photo = _declines_photo_upload(
            text, asking_photo=currently_asking_photo or self.digital.photo_offered
        )

        raw_llm_action = str(res.get("next_action") or "ASK").upper()
        next_action = raw_llm_action
        asking_slot = str(res.get("asking_slot") or "").strip() or None
        spoken_reply = str(res.get("spoken_reply") or "").strip()
        english_gloss = str(res.get("english_gloss") or "").strip()

        if wants_photo or next_action == "AWAIT_PHOTO":
            next_action = "AWAIT_PHOTO"
            asking_slot = "photo"
            self.digital.awaiting_photo = True
            self.digital.photo_offered = True
            # Always speak crisp, clean native file-picker guidance
            if detected_lang in _PHOTO_PICKER_PROMPTS:
                spoken_reply = _PHOTO_PICKER_PROMPTS[detected_lang]
                english_gloss = _PHOTO_PICKER_PROMPTS["en-IN"]
        elif declines_photo and (currently_asking_photo or self.digital.photo_offered):
            next_action = "READY_TO_SUBMIT"
            asking_slot = None
            self.digital.awaiting_photo = False
        else:
            # Hard max of 3 slot-filling turns when user did not request photo upload
            if self.digital.question_count >= 3 and next_action != "READY_TO_SUBMIT":
                next_action = "READY_TO_SUBMIT"

        if spoken_reply:
            spoken_reply, english_gloss = await self._ensure_target_script(
                provider, spoken_reply, english_gloss, detected_lang
            )

        if next_action != "READY_TO_SUBMIT":
            self.digital.question_count += 1
            if next_action in ("OFFER_PHOTO", "AWAIT_PHOTO"):
                self.digital.photo_offered = True
            if next_action == "AWAIT_PHOTO":
                self.digital.awaiting_photo = True
            if asking_slot:
                self.digital.mark_slot_asking(asking_slot)
        else:
            self.digital.awaiting_photo = False

        if spoken_reply:
            self.digital.add_history("saathi", spoken_reply, detected_lang, english_gloss=english_gloss)

        self.digital.last_latency_ms = int((time.perf_counter() - t0) * 1000)
        await self.send_json({
            "type": "digital_slot_update",
            "slots": [s.model_dump() for s in self.digital.slots],
            "asking_slot": asking_slot,
            "next_action": next_action,
            "open_photo_picker": next_action == "AWAIT_PHOTO",
            "awaiting_photo": self.digital.awaiting_photo,
            "spoken_reply": spoken_reply,
            "english_gloss": english_gloss,
            "user_text": text,
            "user_english_gloss": str(res.get("user_english_gloss") or "").strip(),
            "history": [h.model_dump() for h in self.digital.history],
            "latency_ms": self.digital.last_latency_ms,
        })

        if spoken_reply:
            self.digital.status = "DIGITAL_SPEAKING"
            await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_SPEAKING"})
            await self.stream_speech(spoken_reply, detected_lang, "digital_slot_question", t0)

        if next_action == "READY_TO_SUBMIT":
            self.digital.status = "DIGITAL_PORTAL_FILLING"
            await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_PORTAL_FILLING"})
            self.launch_turn(self.handle_digital_submit())
        else:
            self.digital.status = "DIGITAL_QUESTIONING"
            self.audio_buffer.clear()
            await self.send_json({"type": "digital_state", "digital_status": "DIGITAL_QUESTIONING"})

    async def handle_digital_photo_upload(self, filename: str, data_url: str) -> None:
        """Store photo attachment."""
        self.digital.attached_photo_name = filename.strip() or "photo.jpg"
        self.digital.attached_photo_data_url = data_url
        self.digital.awaiting_photo = False
        self.digital.set_slot_verified("photo", filename)
        await self.send_json({
            "type": "digital_photo_accepted",
            "filename": self.digital.attached_photo_name,
            "slots": [s.model_dump() for s in self.digital.slots],
        })

    async def handle_digital_submit(self) -> None:
        """Generate formal petition, animate portal fill, create receipt, optionally dispatch."""
        provider = self.get_provider()
        t0 = time.perf_counter()
        detected_lang = self.digital.detected_lang or "en-IN"
        category_id = self.digital.category_id or "pothole"
        cat = DIGITAL_CATEGORIES.get(category_id, {})
        lang_name = DIGITAL_LANG_NAMES.get(detected_lang, detected_lang)

        helpline = str(cat.get("helpline", "1902"))
        portal_url = str(cat.get("portal_url", "https://pgportal.gov.in/"))
        gps_info = (
            f"{self.digital.gps_label} (Lat {self.digital.gps_lat:.5f}, Lng {self.digital.gps_lng:.5f})"
            if (self.digital.gps_lat or self.digital.gps_lng or self.digital.gps_label)
            else "Not captured"
        )
        tracking_id = f"{cat.get('tracking_prefix', 'REF')}-{datetime.datetime.now().year}-{uuid.uuid4().hex[:4].upper()}"
        history_lines = [
            f"{'Saathi' if h.speaker == 'saathi' else 'User'}: {h.text}"
            + (f" ({h.english_gloss})" if h.english_gloss else "")
            for h in self.digital.history
        ]
        sys_prompt = DIGITAL_PETITION_SYSTEM_PROMPT.format(
            lang_name=lang_name,
            detected_lang=detected_lang,
            portal_name=cat.get("portal_name", "Government Portal"),
            department=cat.get("department", "Government Department"),
            form_category=cat.get("form_category", "Civic Complaint"),
            tracking_id=tracking_id,
            expected_timeline=cat.get("expected_timeline", "48 hours"),
            helpline=helpline,
            gps_info=gps_info,
            attached_photo_name=self.digital.attached_photo_name or "None",
            slots_json=json.dumps(self.digital.slots_dict(), ensure_ascii=False),
            history_text="\n".join(history_lines) or "(intake completed)",
        )
        res = await self.generate_json_resilient(sys_prompt, "Generate formal petition and spoken confirmation now.", temperature=0.2)

        ward_landmark = str(res.get("ward_landmark") or self.digital.gps_label or "Local Area (see description)").strip()
        duration_reported = str(res.get("duration_reported") or "Reported today").strip()
        urgency = str(res.get("urgency") or "High").strip()
        if urgency not in ("High", "Medium", "Critical"):
            urgency = "High"
        formal_subject = str(res.get("formal_subject") or f"Complaint: {cat.get('form_category', 'Civic Issue')}").strip()
        formal_description = str(res.get("formal_description") or "").strip()
        spoken_confirmation = str(res.get("spoken_confirmation") or "").strip()

        portal_payload = DigitalPortalPayload(
            portal_name=cat.get("portal_name", "Government Portal"),
            portal_url=portal_url,
            department=cat.get("department", "Government Department"),
            category=cat.get("form_category", "Civic Complaint"),
            ward_landmark=ward_landmark,
            duration_reported=duration_reported,
            urgency=urgency,  # type: ignore
            formal_subject=formal_subject,
            formal_description=formal_description,
            attached_photo_name=self.digital.attached_photo_name,
            expected_timeline=cat.get("expected_timeline", "48 hours"),
            gps_lat=self.digital.gps_lat,
            gps_lng=self.digital.gps_lng,
            gps_label=self.digital.gps_label,
            helpline=helpline,
        )
        self.digital.portal_payload = portal_payload

        ai_latency_ms = int((time.perf_counter() - t0) * 1000)
        await self.send_json({"type": "latency_update", "latency_ms": ai_latency_ms})

        gps_field_val = (
            f"{self.digital.gps_label} ({self.digital.gps_lat:.4f}, {self.digital.gps_lng:.4f})"
            if (self.digital.gps_lat or self.digital.gps_lng)
            else (self.digital.gps_label or "Ward / Landmark verified")
        )
        portal_fields = [
            {"field": "Portal", "value": portal_payload.portal_name},
            {"field": "Ministry / Dept", "value": portal_payload.department},
            {"field": "Category", "value": portal_payload.category},
            {"field": "GPS & Ward", "value": gps_field_val},
            {"field": "Ward / Landmark", "value": portal_payload.ward_landmark},
            {"field": "Duration", "value": portal_payload.duration_reported},
            {"field": "Formal Subject", "value": portal_payload.formal_subject},
            {"field": "Description", "value": portal_payload.formal_description[:120] + "…" if len(portal_payload.formal_description) > 120 else portal_payload.formal_description},
            {"field": "Urgency", "value": portal_payload.urgency},
            {"field": "Photo", "value": portal_payload.attached_photo_name or "No photo"},
        ]
        for i, field_data in enumerate(portal_fields):
            await self.send_json({
                "type": "digital_portal_field",
                "index": i,
                "total": len(portal_fields),
                "field": field_data["field"],
                "value": field_data["value"],
            })
            await asyncio.sleep(0.10)

        dispatch_status: dict[str, str] = {}
        webhook_url = (
            os.getenv("GOV_DISPATCH_WEBHOOK_URL", "").strip()
            or os.getenv("DISPATCH_WEBHOOK_URL", "").strip()
        )
        if webhook_url:
            try:
                from httpx import AsyncClient
                async with AsyncClient(timeout=8.0) as client:
                    r = await client.post(webhook_url, json={
                        "tracking_id": tracking_id,
                        "portal_payload": portal_payload.model_dump(),
                        "detected_lang": detected_lang,
                        "submitted_at": datetime.datetime.utcnow().isoformat() + "Z",
                    })
                dispatch_status["webhook"] = "sent" if r.status_code < 300 else f"http_{r.status_code}"
            except Exception as e:
                dispatch_status["webhook"] = f"error: {e}"
                logger.warning("Digital dispatch webhook failed: %s", e)

        smtp_host = os.getenv("DISPATCH_SMTP_HOST", "").strip()
        smtp_to = os.getenv("DISPATCH_SMTP_TO", "").strip()
        if smtp_host and smtp_to:
            try:
                msg = EmailMessage()
                msg["Subject"] = f"[Saathi Petition] {formal_subject} [{tracking_id}]"
                msg["From"] = os.getenv("DISPATCH_SMTP_USER", "saathi@example.com")
                msg["To"] = smtp_to
                msg.set_content(
                    f"Tracking ID: {tracking_id}\n"
                    f"Portal: {portal_payload.portal_name}\n"
                    f"Department: {portal_payload.department}\n\n"
                    f"Subject: {formal_subject}\n\n"
                    f"{formal_description}\n\n"
                    f"Ward/Landmark: {ward_landmark}\n"
                    f"Duration: {duration_reported}\n"
                    f"Urgency: {urgency}\n"
                    f"Expected Timeline: {portal_payload.expected_timeline}\n"
                )
                with smtplib.SMTP(smtp_host, int(os.getenv("DISPATCH_SMTP_PORT", "587"))) as smtp:
                    smtp.starttls()
                    smtp.login(os.getenv("DISPATCH_SMTP_USER", ""), os.getenv("DISPATCH_SMTP_PASS", ""))
                    smtp.send_message(msg)
                dispatch_status["smtp"] = "sent"
            except Exception as e:
                dispatch_status["smtp"] = f"error: {e}"
                logger.warning("Digital dispatch SMTP failed: %s", e)

        submitted_at = datetime.datetime.now().isoformat()
        receipt = DigitalReceipt(
            tracking_id=tracking_id,
            portal_name=portal_payload.portal_name,
            portal_url=portal_url,
            department=portal_payload.department,
            category=portal_payload.category,
            ward_landmark=ward_landmark,
            formal_subject=formal_subject,
            formal_description=formal_description,
            attached_photo_name=self.digital.attached_photo_name,
            attached_photo_data_url=self.digital.attached_photo_data_url,
            expected_timeline=portal_payload.expected_timeline,
            submitted_at_iso=submitted_at,
            detected_lang=detected_lang,
            spoken_confirmation=spoken_confirmation,
            dispatch_status=dispatch_status,
            gps_lat=self.digital.gps_lat,
            gps_lng=self.digital.gps_lng,
            gps_label=self.digital.gps_label,
            helpline=helpline,
        )
        self.digital.receipt = receipt
        self.digital.status = "DIGITAL_RECEIPT_READY"
        self.digital.last_latency_ms = int((time.perf_counter() - t0) * 1000)

        try:
            _save_grievance_row({
                "session_id": self.session_id,
                "tracking_id": receipt.tracking_id,
                "portal_name": receipt.portal_name,
                "portal_url": receipt.portal_url,
                "department": receipt.department,
                "category": receipt.category,
                "ward_landmark": receipt.ward_landmark,
                "formal_subject": receipt.formal_subject,
                "formal_description": receipt.formal_description,
                "gps_lat": receipt.gps_lat,
                "gps_lng": receipt.gps_lng,
                "gps_label": receipt.gps_label,
                "attached_photo_name": receipt.attached_photo_name,
                "attached_photo_data_url": receipt.attached_photo_data_url,
                "expected_timeline": receipt.expected_timeline,
                "helpline": receipt.helpline,
                "submitted_at": receipt.submitted_at_iso,
                "detected_lang": receipt.detected_lang,
                "dispatch_status": json.dumps(dispatch_status),
                "spoken_confirmation": receipt.spoken_confirmation,
            })
        except Exception as db_exc:
            logger.warning("SQLite grievance persist failed: %s", db_exc)

        await self.send_json({
            "type": "digital_receipt_ready",
            "receipt": receipt.model_dump(),
            "portal_payload": portal_payload.model_dump(),
            "latency_ms": self.digital.last_latency_ms,
        })

        if spoken_confirmation:
            await self.stream_speech(spoken_confirmation, detected_lang, "digital_confirmation", t0, wait_for_playback=False)


# ── WebSocket endpoint ─────────────────────────────────────────────────────────

@app.websocket("/ws/session/{session_id}")
async def session_ws(websocket: WebSocket, session_id: str) -> None:
    await websocket.accept()
    orch = SessionOrchestrator(ws=websocket, session_id=session_id)

    # Send initial config alongside first state_change
    p = _default_provider
    await websocket.send_text(json.dumps({
        "type": "init",
        "provider": p.name if p else "free",
        "capabilities": p.capabilities if p else {"provider": "free", "stt_mode": "browser"},
        "has_sarvam": bool(os.getenv("SARVAM_API_KEY", "").strip() and os.getenv("SARVAM_API_KEY") != "your_sarvam_api_key_here"),
        "has_free": bool(os.getenv("GROQ_API_KEY", "").strip() or os.getenv("GEMINI_API_KEY", "").strip()),
        "error": _default_provider_error,
    }, ensure_ascii=False))
    await orch.emit_state_change("Connected")

    # Show init error as toast if provider failed to load
    if _default_provider_error:
        await orch.send_json({"type": "error_toast", "message": _default_provider_error})

    try:
        while True:
            message = await websocket.receive()
            if message.get("type") == "websocket.disconnect":
                break

            if "bytes" in message and message["bytes"] is not None:
                pcm_chunk = message["bytes"]
                if (orch.state.status in ("BRIEFING", "LISTENING_TO_LOCAL")
                        or orch.digital.status == "DIGITAL_LISTENING"
                        or orch._capturing_user_voice):
                    if len(orch.audio_buffer) + len(pcm_chunk) <= orch.MAX_AUDIO_BYTES:
                        orch.audio_buffer.extend(pcm_chunk)
                continue

            raw_text = message.get("text")
            if not raw_text:
                continue
            try:
                event = json.loads(raw_text)
            except json.JSONDecodeError:
                continue

            etype = event.get("type")

            if etype == "ping":
                await orch.send_json({"type": "pong"})

            elif etype == "client_ready":
                orch.client_playback_ack = bool(event.get("playback_ack"))

            elif etype == "tts_playback_done":
                tid = str(event.get("turn_id") or "")
                if not tid or orch._active_tts_turn_id == tid:
                    orch._playback_done_event.set()

            elif etype == "set_languages":
                src = event.get("source_lang")
                tgt = event.get("target_lang")
                if src in LANGUAGE_NAMES:
                    orch.state.source_lang = src
                if tgt in LANGUAGE_NAMES:
                    if tgt != orch.state.target_lang:
                        orch.state.precomputed_opener = None
                    orch.state.target_lang = tgt
                await orch.emit_state_change("Languages updated")

            elif etype == "switch_provider":
                await orch.cancel_active_turn("switch_provider")
                await orch.switch_provider(str(event.get("provider", "free")))

            elif etype == "start_briefing":
                await orch.cancel_active_turn("new_briefing")
                orch._capturing_user_voice = False
                orch.audio_buffer.clear()
                orch.state.status = "BRIEFING"
                await orch.emit_state_change("Listening to your request…")

            elif etype == "end_briefing":
                await orch.cancel_active_turn("end_briefing")
                orch.launch_turn(orch.handle_end_briefing(text_override=event.get("text")))

            elif etype == "start_proxy":
                await orch.cancel_active_turn("start_proxy")
                orch.launch_turn(orch.handle_start_proxy())

            elif etype == "end_local_turn":
                override_text = event.get("text")
                if override_text and str(override_text).strip():
                    await orch.cancel_active_turn("manual_local_text")
                elif orch.active_turn_task and not orch.active_turn_task.done():
                    continue
                orch.launch_turn(orch.handle_end_local_turn(text_override=override_text))

            elif etype == "barge_in":
                await orch.cancel_active_turn("barge_in")
                orch.audio_buffer.clear()
                orch._capturing_user_voice = False
                orch.state.status = "LISTENING_TO_LOCAL"
                await orch.emit_state_change(f"Interrupted — listening to {orch.state.local_context_role}…")

            elif etype == "start_user_voice":
                await orch.cancel_active_turn("user_voice_start")
                orch.audio_buffer.clear()
                orch._capturing_user_voice = True

            elif etype == "step_in":
                await orch.cancel_active_turn("step_in")
                orch.launch_turn(orch.handle_user_stepin(text_override=event.get("text")))

            elif etype == "user_decision":
                await orch.cancel_active_turn("user_decision")
                orch.launch_turn(orch.handle_user_decision(
                    decision=str(event.get("decision") or "approve"),
                    note=event.get("note"),
                ))

            elif etype == "force_complete":
                await orch.cancel_active_turn("force_complete")
                orch._capturing_user_voice = False
                orch.launch_turn(orch.handle_debrief())

            elif etype == "replay_takeaway":
                if orch.state.takeaway and orch.state.takeaway.spoken_summary:
                    await orch.cancel_active_turn("replay_takeaway")
                    orch.launch_turn(orch.stream_speech(
                        text=orch.state.takeaway.spoken_summary,
                        language_code=orch.state.source_lang,
                        purpose="debrief",
                        turn_start_ts=time.perf_counter(),
                        wait_for_playback=False,
                    ))

            elif etype == "ask_followup":
                followup_text = str(event.get("text") or "").strip()
                if followup_text:
                    await orch.cancel_active_turn("ask_followup")
                    orch.launch_turn(orch.handle_followup(followup_text))

            elif etype == "digital_start_listening":
                await orch.cancel_active_turn("digital_start_listening")
                preset_cat = event.get("category_id")
                speak_prompt = bool(event.get("speak_prompt"))
                if speak_prompt and preset_cat and preset_cat in DIGITAL_CATEGORIES:
                    orch.launch_turn(
                        orch.handle_digital_start_listening(
                            preset_category=str(preset_cat),
                            speak_prompt=True,
                        )
                    )
                else:
                    orch.audio_buffer.clear()
                    orch.digital.reset(keep_preview_lang=True)
                    if preset_cat and preset_cat in DIGITAL_CATEGORIES:
                        orch.digital.category_id = preset_cat  # type: ignore
                    orch.digital.status = "DIGITAL_LISTENING"
                    await orch.send_json({
                        "type": "digital_state",
                        "digital_status": "DIGITAL_LISTENING",
                        "preset_category": preset_cat,
                    })

            elif etype == "digital_end_intake":
                override_text = event.get("text")
                await orch.cancel_active_turn("digital_end_intake")
                orch.launch_turn(orch.handle_digital_end_intake(text_override=override_text))

            elif etype == "digital_slot_reply":
                override_text = event.get("text")
                if override_text and str(override_text).strip():
                    await orch.cancel_active_turn("digital_slot_reply_text")
                elif orch.active_turn_task and not orch.active_turn_task.done():
                    continue
                orch.launch_turn(orch.handle_digital_slot_turn(text_override=override_text))

            elif etype == "digital_start_slot_voice":
                await orch.cancel_active_turn("digital_slot_voice_start")
                orch.audio_buffer.clear()
                orch.digital.status = "DIGITAL_LISTENING"
                await orch.send_json({"type": "digital_state", "digital_status": "DIGITAL_LISTENING"})

            elif etype == "digital_replay_confirmation":
                if orch.digital.receipt and orch.digital.receipt.spoken_confirmation:
                    await orch.cancel_active_turn("digital_replay_confirmation")
                    orch.launch_turn(orch.stream_speech(
                        text=orch.digital.receipt.spoken_confirmation,
                        language_code=orch.digital.receipt.detected_lang or "en-IN",
                        purpose="digital_confirmation",
                        turn_start_ts=time.perf_counter(),
                        wait_for_playback=False,
                    ))

            elif etype == "digital_photo_upload":
                filename = str(event.get("filename") or "photo.jpg")
                data_url = str(event.get("data_url") or "")
                was_awaiting = orch.digital.awaiting_photo or orch.digital.photo_offered
                if data_url:
                    await orch.handle_digital_photo_upload(filename, data_url)
                # Auto-submit once required core details are filled (or user was explicitly at the photo step)
                if not orch.digital.missing_required_slots() or was_awaiting or orch.digital.question_count >= 2:
                    await orch.cancel_active_turn("digital_submit_after_photo")
                    orch.launch_turn(orch.handle_digital_submit())

            elif etype == "digital_submit":
                await orch.cancel_active_turn("digital_submit")
                orch.launch_turn(orch.handle_digital_submit())

            elif etype == "digital_speak_category":
                cat_id = str(event.get("category_id") or "pothole")
                lang = str(event.get("lang") or orch.digital.preview_lang or "te-IN")
                cat = DIGITAL_CATEGORIES.get(cat_id, {})
                spoken = cat.get("spoken_labels", {}).get(lang, cat.get("title", cat_id))
                if spoken:
                    await orch.cancel_active_turn("digital_speak_category")
                    orch.launch_turn(orch.stream_speech(spoken, lang, "digital_category_label", time.perf_counter(), wait_for_playback=False))

            elif etype == "digital_set_preview_lang":
                lang = str(event.get("lang") or "te-IN")
                if lang in {"te-IN", "hi-IN", "ta-IN", "kn-IN", "en-IN"}:
                    orch.digital.preview_lang = lang
                await orch.send_json({"type": "digital_state", "digital_status": orch.digital.status})

            elif etype == "digital_set_gps":
                orch.digital.gps_lat = float(event.get("lat") or 0.0)
                orch.digital.gps_lng = float(event.get("lng") or 0.0)
                orch.digital.gps_label = str(event.get("label") or "").strip()
                if orch.digital.gps_label:
                    loc_slot = orch.digital.get_slot("location")
                    if loc_slot and not loc_slot.value:
                        orch.digital.set_slot_verified("location", orch.digital.gps_label)
                        await orch.send_json({
                            "type": "digital_photo_accepted",
                            "slots": [s.model_dump() for s in orch.digital.slots],
                        })

            elif etype == "digital_set_landmark":
                landmark = str(event.get("landmark") or "").strip()
                if landmark:
                    orch.digital.gps_label = landmark
                    orch.digital.set_slot_verified("location", landmark)
                    await orch.send_json({
                        "type": "digital_photo_accepted",
                        "slots": [s.model_dump() for s in orch.digital.slots],
                    })

            elif etype == "digital_reset":
                await orch.cancel_active_turn("digital_reset")
                orch.digital.reset(keep_preview_lang=True)
                await orch.send_json({"type": "digital_state", "digital_status": "DIGITAL_IDLE"})

            elif etype == "reset_session":
                await orch.cancel_active_turn("reset_session")
                orch._capturing_user_voice = False
                orch.audio_buffer.clear()
                orch.state.reset_mission()
                await orch.emit_state_change("Ready for a new conversation")

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected: %s", session_id)
    finally:
        orch.closed = True
        await orch.cancel_active_turn("disconnect")


@app.get("/api/digital/categories")
async def get_digital_categories() -> dict:
    return {"categories": DIGITAL_CATEGORIES}


@app.get("/api/grievances")
async def get_grievances() -> list[dict]:
    try:
        init_db()
        conn = sqlite3.connect(str(DB_PATH))
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT * FROM grievances ORDER BY submitted_at DESC LIMIT 100"
        ).fetchall()
        conn.close()
        result = []
        for r in rows:
            item = dict(r)
            item["submitted_at_iso"] = item.get("submitted_at", "")
            try:
                item["dispatch_status"] = json.loads(item.get("dispatch_status") or "{}")
            except Exception:
                item["dispatch_status"] = {}
            result.append(item)
        return result
    except Exception as exc:
        logger.warning("Failed to load grievances: %s", exc)
        return []


@app.post("/api/grievances/submit")
async def submit_grievance(payload: dict) -> dict:
    try:
        init_db()
        tracking_id = str(payload.get("tracking_id") or f"PGRS-{datetime.datetime.now().year}-{uuid.uuid4().hex[:4].upper()}")
        row = {**payload, "tracking_id": tracking_id}
        gid = _save_grievance_row(row)
        return {"id": gid, "tracking_id": tracking_id, "status": "filed"}
    except Exception as exc:
        return {"error": str(exc)}


@app.delete("/api/grievances")
@app.post("/api/grievances/clear")
async def clear_grievances() -> dict:
    try:
        init_db()
        conn = sqlite3.connect(str(DB_PATH))
        conn.execute("DELETE FROM grievances")
        conn.commit()
        conn.close()
        return {"cleared": True}
    except Exception as exc:
        logger.warning("Failed to clear grievances: %s", exc)
        return {"cleared": False, "error": str(exc)}


_VOICE_LANG_DETECT_MAP: list[tuple[str, tuple[str, ...]]] = [
    ("hi", ("hindi", "hindee", "hindustani", "हिन्दी", "हिंदी", "indy", "indi", "inthi")),
    ("te", ("telugu", "telgu", "telugoo", "telago", "తెలుగు", "delugu")),
    ("ta", ("tamil", "tamizh", "thamil", "tamel", "tomil", "தமிழ்")),
    ("kn", ("kannada", "kanada", "kannad", "canada", "ಕನ್ನಡ")),
    ("en", ("english", "angrezi", "angreji", "inglish", "inglis")),
]


@app.post("/api/detect-language")
async def detect_spoken_language(request: Request) -> dict:
    """Transcribe short 16kHz mono PCM clip and map spoken language choice -> en|hi|te|ta|kn."""
    pcm_bytes = await request.body()
    if len(pcm_bytes) < 3200:
        return {"text": "", "lang": None}

    provider = get_default_provider()
    text = ""
    detected_bcp = ""
    try:
        if provider.stt_mode != "browser":
            text, detected_bcp = await asyncio.wait_for(provider.transcribe_auto(pcm_bytes), timeout=9.0)
    except Exception as exc:
        logger.warning("Primary auto-STT in /api/detect-language failed: %s", exc)

    if not text:
        try:
            backup = FreeVoiceProvider()
            if backup.stt_mode != "browser":
                text, detected_bcp = await asyncio.wait_for(backup.transcribe_auto(pcm_bytes), timeout=9.0)
        except Exception as exc:
            logger.warning("Backup auto-STT in /api/detect-language failed: %s", exc)

    norm = text.lower().strip()
    matched: Optional[str] = None
    for code, kws in _VOICE_LANG_DETECT_MAP:
        if any(kw in norm for kw in kws):
            matched = code
            break

    if not matched and detected_bcp:
        prefix = detected_bcp.split("-")[0].lower()
        if prefix in ("en", "hi", "te", "ta", "kn"):
            matched = prefix

    return {"text": text, "lang": matched}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", "8000")),
        reload=True,
    )
