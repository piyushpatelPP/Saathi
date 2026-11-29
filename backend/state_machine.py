from __future__ import annotations

import time
import uuid
from typing import Literal, Optional
from pydantic import BaseModel, Field

TaskStatus = Literal[
    "IDLE",
    "BRIEFING",
    "PARSING_BRIEF",
    "ACTIVE_PROXY",
    "LISTENING_TO_LOCAL",
    "THINKING",
    "AGENT_SPEAKING",
    "NEEDS_USER_CALL",
    "WRAPPING_UP",
    "TAKEAWAY_READY",
]


class ChecklistItem(BaseModel):
    id: str
    label: str
    question_intent: str
    status: Literal["pending", "probing", "verified"] = "pending"
    verified_value: Optional[str] = None
    attempts: int = 0


class TranscriptEntry(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:8])
    speaker: Literal["user", "saathi", "local"]
    text: str
    gloss: Optional[str] = None
    lang: str
    timestamp_ms: int = Field(default_factory=lambda: int(time.time() * 1000))


class ApprovalContext(BaseModel):
    conflict_summary: str
    guardrail_violated: str
    local_statement: str
    recommended_counter: Optional[str] = None
    spoken_prompt: Optional[str] = None


class TakeawayFact(BaseModel):
    label: str
    value: str
    highlight: bool = False
    original_quote: Optional[str] = None


class TakeawayData(BaseModel):
    headline: str
    spoken_summary: str
    takeaway_facts: list[TakeawayFact] = Field(default_factory=list)
    action_advice: Optional[str] = None


class TaskState(BaseModel):
    session_id: str
    source_lang: str = "en-IN"
    target_lang: str = "te-IN"
    raw_instruction: str = ""
    objective: str = ""
    local_context_role: str = "Local"
    persona_hint: str = "Anna"
    checklist: list[ChecklistItem] = Field(default_factory=list)
    collected_facts: dict[str, str] = Field(default_factory=dict)
    hard_guardrails: list[str] = Field(default_factory=list)
    keyterms: list[str] = Field(default_factory=list)
    status: TaskStatus = "IDLE"
    active_checklist_id: Optional[str] = None
    active_probing_label: Optional[str] = None
    pending_approval: Optional[ApprovalContext] = None
    conversation_history: list[TranscriptEntry] = Field(default_factory=list)
    takeaway: Optional[TakeawayData] = None
    precomputed_opener: Optional[dict] = None
    consecutive_unclear: int = 0
    last_latency_ms: Optional[int] = None
    turn_count: int = 0

    def reset_mission(self) -> None:
        self.raw_instruction = ""
        self.objective = ""
        self.local_context_role = "Local"
        self.persona_hint = "Anna"
        self.checklist = []
        self.collected_facts = {}
        self.hard_guardrails = []
        self.keyterms = []
        self.status = "IDLE"
        self.active_checklist_id = None
        self.active_probing_label = None
        self.pending_approval = None
        self.conversation_history = []
        self.takeaway = None
        self.precomputed_opener = None
        self.consecutive_unclear = 0
        self.turn_count = 0

    def add_transcript(
        self,
        speaker: Literal["user", "saathi", "local"],
        text: str,
        lang: str,
        gloss: Optional[str] = None,
    ) -> TranscriptEntry:
        entry = TranscriptEntry(
            speaker=speaker,
            text=text,
            gloss=gloss,
            lang=lang,
        )
        self.conversation_history.append(entry)
        return entry

    def mark_probing(
        self,
        checklist_id: Optional[str],
        probing_label: Optional[str],
        count_attempt: bool = True,
    ) -> None:
        self.active_checklist_id = checklist_id
        self.active_probing_label = probing_label
        for item in self.checklist:
            if item.status == "verified":
                continue
            if checklist_id and item.id == checklist_id:
                item.status = "probing"
                if count_attempt:
                    item.attempts += 1
            else:
                item.status = "pending"

    def record_user_override(self, decision: str, conflict: str, note: Optional[str] = None) -> None:
        """Update guardrails after a user approval/counter so the same conflict never re-triggers."""
        conflict_tokens = {w.strip("₹.,!?()[]{}:;\"'") for w in conflict.lower().split() if len(w) >= 3 or w.isdigit()}
        kept: list[str] = []
        for g in self.hard_guardrails:
            g_tokens = {w.strip("₹.,!?()[]{}:;\"'") for w in g.lower().split() if len(w) >= 3 or w.isdigit()}
            # Drop guardrail replaced by this approval/counter (keep unrelated guardrails intact)
            if conflict_tokens & g_tokens:
                continue
            kept.append(g)

        if decision == "approve":
            self.hard_guardrails = [
                f"[USER APPROVED '{conflict}': proceed without asking approval again]"
            ] + kept
        elif decision == "counter" and note and note.strip():
            self.hard_guardrails = [
                f"[NEW USER COUNTER/LIMIT: {note.strip()} (replaces: {conflict})]"
            ] + kept
        elif decision == "voice" and note and note.strip():
            self.hard_guardrails = [
                f"[USER VOICE INSTRUCTION: {note.strip()} (resolves: {conflict})]"
            ] + kept

    def retire_exhausted_probing(self, max_attempts: int = 2) -> list[ChecklistItem]:
        """Auto-close items probed >= max_attempts times so conversation never loops."""
        retired: list[ChecklistItem] = []
        for item in self.checklist:
            if item.status != "verified" and item.attempts >= max_attempts:
                item.status = "verified"
                if not item.verified_value:
                    item.verified_value = "Not specified separately"
                self.collected_facts[item.label] = item.verified_value
                retired.append(item)
        return retired

    def apply_fact_updates(self, updates: list[dict]) -> list[ChecklistItem]:
        changed: list[ChecklistItem] = []
        existing_by_id = {item.id: item for item in self.checklist}

        for upd in updates:
            cid = str(upd.get("checklist_id") or "").strip()
            label = str(upd.get("label") or cid or "Detail").strip()
            value = str(upd.get("value") or "").strip()
            if not value:
                continue

            self.collected_facts[label] = value
            if cid in existing_by_id:
                item = existing_by_id[cid]
                item.status = "verified"
                item.verified_value = value
                changed.append(item)
            else:
                new_id = cid or f"extra_{len(self.checklist) + 1}"
                if new_id in existing_by_id:
                    item = existing_by_id[new_id]
                    item.status = "verified"
                    item.verified_value = value
                    changed.append(item)
                else:
                    new_item = ChecklistItem(
                        id=new_id,
                        label=label,
                        question_intent=label,
                        status="verified",
                        verified_value=value,
                    )
                    self.checklist.append(new_item)
                    existing_by_id[new_id] = new_item
                    changed.append(new_item)

        return changed

    def pending_items(self) -> list[ChecklistItem]:
        return [item for item in self.checklist if item.status != "verified"]

    def all_verified(self) -> bool:
        return len(self.checklist) > 0 and all(item.status == "verified" for item in self.checklist)


# ── Do Digital Task State Machine ──────────────────────────────────────────────

DigitalStatus = Literal[
    "DIGITAL_IDLE",
    "DIGITAL_LISTENING",
    "DIGITAL_THINKING",
    "DIGITAL_SPEAKING",
    "DIGITAL_QUESTIONING",
    "DIGITAL_PORTAL_FILLING",
    "DIGITAL_RECEIPT_READY",
]

DigitalCategoryId = Literal["pothole", "streetlight", "water", "clinic", "ration"]


class DigitalSlot(BaseModel):
    id: Literal["issue", "location", "duration", "photo"]
    label: str
    status: Literal["pending", "asking", "verified"] = "pending"
    value: Optional[str] = None
    optional: bool = False


class DigitalTranscriptEntry(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:8])
    speaker: Literal["user", "saathi"]
    text: str
    english_gloss: Optional[str] = None
    lang: str
    timestamp_ms: int = Field(default_factory=lambda: int(time.time() * 1000))


class DigitalPortalPayload(BaseModel):
    portal_name: str
    portal_url: str
    department: str
    category: str
    ward_landmark: str
    duration_reported: str
    urgency: Literal["High", "Medium", "Critical"] = "High"
    formal_subject: str
    formal_description: str
    attached_photo_name: Optional[str] = None
    expected_timeline: str = "24-48 hours"
    gps_lat: float = 0.0
    gps_lng: float = 0.0
    gps_label: str = ""
    helpline: str = "1902"


class DigitalReceipt(BaseModel):
    tracking_id: str
    portal_name: str
    portal_url: str = "https://pgportal.gov.in/"
    department: str
    category: str
    ward_landmark: str
    formal_subject: str
    formal_description: str
    attached_photo_name: Optional[str] = None
    attached_photo_data_url: Optional[str] = None
    expected_timeline: str
    submitted_at_iso: str
    detected_lang: str
    spoken_confirmation: str
    dispatch_status: dict = Field(default_factory=dict)
    gps_lat: float = 0.0
    gps_lng: float = 0.0
    gps_label: str = ""
    helpline: str = "1902"


def _default_digital_slots() -> list[DigitalSlot]:
    return [
        DigitalSlot(id="issue", label="Problem", status="pending", optional=False),
        DigitalSlot(id="location", label="Area / Landmark", status="pending", optional=False),
        DigitalSlot(id="duration", label="How Long", status="pending", optional=False),
        DigitalSlot(id="photo", label="Photo", status="pending", optional=True),
    ]


class DigitalTaskState(BaseModel):
    status: DigitalStatus = "DIGITAL_IDLE"
    detected_lang: Optional[str] = None
    language_locked: bool = False
    preview_lang: str = "te-IN"
    category_id: Optional[DigitalCategoryId] = None
    slots: list[DigitalSlot] = Field(default_factory=_default_digital_slots)
    question_count: int = 0
    photo_offered: bool = False
    awaiting_photo: bool = False
    attached_photo_name: Optional[str] = None
    attached_photo_data_url: Optional[str] = None
    current_question: Optional[str] = None
    current_question_gloss: Optional[str] = None
    history: list[DigitalTranscriptEntry] = Field(default_factory=list)
    portal_payload: Optional[DigitalPortalPayload] = None
    receipt: Optional[DigitalReceipt] = None
    gps_lat: float = 0.0
    gps_lng: float = 0.0
    gps_label: str = ""
    last_latency_ms: Optional[int] = None

    def reset(self, keep_preview_lang: bool = True) -> None:
        preview = self.preview_lang if keep_preview_lang else "te-IN"
        self.status = "DIGITAL_IDLE"
        self.detected_lang = None
        self.language_locked = False
        self.preview_lang = preview
        self.category_id = None
        self.slots = _default_digital_slots()
        self.question_count = 0
        self.photo_offered = False
        self.awaiting_photo = False
        self.attached_photo_name = None
        self.attached_photo_data_url = None
        self.current_question = None
        self.current_question_gloss = None
        self.history = []
        self.portal_payload = None
        self.receipt = None
        self.gps_lat = 0.0
        self.gps_lng = 0.0
        self.gps_label = ""

    def add_history(
        self,
        speaker: Literal["user", "saathi"],
        text: str,
        lang: str,
        english_gloss: Optional[str] = None,
    ) -> DigitalTranscriptEntry:
        entry = DigitalTranscriptEntry(
            speaker=speaker,
            text=text,
            english_gloss=english_gloss,
            lang=lang,
        )
        self.history.append(entry)
        return entry

    def get_slot(self, slot_id: str) -> Optional[DigitalSlot]:
        return next((s for s in self.slots if s.id == slot_id), None)

    def set_slot_verified(self, slot_id: str, value: str) -> None:
        clean = value.strip()
        if not clean:
            return
        slot = self.get_slot(slot_id)
        if slot:
            slot.status = "verified"
            slot.value = clean

    def mark_slot_asking(self, slot_id: Optional[str]) -> None:
        for slot in self.slots:
            if slot.status == "verified":
                continue
            slot.status = "asking" if slot_id and slot.id == slot_id else "pending"

    def missing_required_slots(self) -> list[DigitalSlot]:
        return [s for s in self.slots if not s.optional and s.status != "verified"]

    def slots_dict(self) -> dict[str, Optional[str]]:
        return {s.id: s.value for s in self.slots}
