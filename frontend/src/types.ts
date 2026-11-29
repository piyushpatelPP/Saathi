export type TaskStatus =
  | "IDLE"
  | "BRIEFING"
  | "PARSING_BRIEF"
  | "ACTIVE_PROXY"
  | "LISTENING_TO_LOCAL"
  | "THINKING"
  | "AGENT_SPEAKING"
  | "NEEDS_USER_CALL"
  | "WRAPPING_UP"
  | "TAKEAWAY_READY";

export interface ChecklistItem {
  id: string;
  label: string;
  question_intent: string;
  status: "pending" | "probing" | "verified";
  verified_value?: string | null;
}

export interface TranscriptEntry {
  id: string;
  speaker: "user" | "saathi" | "local";
  text: string;
  gloss?: string | null;
  lang: string;
  timestamp_ms: number;
}

export interface ApprovalContext {
  conflict_summary: string;
  guardrail_violated: string;
  local_statement: string;
  recommended_counter?: string | null;
  spoken_prompt?: string | null;
}

export interface TakeawayFact {
  label: string;
  value: string;
  highlight: boolean;
  original_quote?: string | null;
}

export interface TakeawayData {
  headline: string;
  spoken_summary: string;
  takeaway_facts: TakeawayFact[];
  action_advice?: string | null;
}

export interface NativeBanner {
  native: string;
  english: string;
}

export interface BriefData {
  objective: string;
  local_context_role: string;
  persona_hint: string;
  checklist: ChecklistItem[];
  hard_guardrails: string[];
  keyterms: string[];
  raw_instruction: string;
}

export interface LanguageOption {
  code: string;
  label: string;
  native: string;
}

export type SttMode = "cloud" | "browser";
export type TtsMode = "edge" | "browser";

export interface ProviderCapabilities {
  provider: string;
  label: string;
  detail: string;
  stt_mode: SttMode;
  tts_mode: TtsMode;
  llm: string;
  ready: boolean;
}

// ── Digital Task Types ────────────────────────────────────────────────────

export type AppMode = "talk" | "digital";

export type DigitalTaskStatus =
  | "DIGITAL_IDLE"
  | "DIGITAL_LISTENING"
  | "DIGITAL_THINKING"
  | "DIGITAL_SPEAKING"
  | "DIGITAL_QUESTIONING"
  | "DIGITAL_PORTAL_FILLING"
  | "DIGITAL_RECEIPT_READY";

export type DigitalCategoryId = "pothole" | "streetlight" | "water" | "clinic" | "ration";

export interface DigitalSlot {
  id: "issue" | "location" | "duration" | "photo";
  label: string;
  status: "pending" | "asking" | "verified";
  value?: string | null;
  optional: boolean;
}

export interface DigitalCategory {
  title: string;
  portal_name: string;
  portal_url: string;
  department: string;
  form_category: string;
  tracking_prefix: string;
  expected_timeline: string;
  spoken_labels: Record<string, string>;
  card_prompt: Record<string, string>;
}

export interface DigitalTranscriptEntry {
  id: string;
  speaker: "user" | "saathi";
  text: string;
  english_gloss?: string | null;
  lang: string;
  timestamp_ms: number;
}

export interface DigitalPortalField {
  field: string;
  value: string;
  index: number;
  total: number;
}

export interface DigitalGpsData {
  lat: number;
  lng: number;
  accuracy: number;
  label: string;
}

export interface DigitalReceipt {
  tracking_id: string;
  portal_name: string;
  portal_url?: string;
  department: string;
  category: string;
  ward_landmark: string;
  formal_subject: string;
  formal_description: string;
  attached_photo_name?: string | null;
  attached_photo_data_url?: string | null;
  expected_timeline: string;
  submitted_at_iso: string;
  detected_lang: string;
  spoken_confirmation: string;
  dispatch_status: Record<string, string>;
  gps_lat?: number;
  gps_lng?: number;
  gps_label?: string;
  helpline?: string;
}

export interface GrievanceRecord extends DigitalReceipt {
  id: string;
  session_id?: string;
}
