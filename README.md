# Saathi --- Autonomous Bilingual Voice Companion (PWA)

**Saathi** (`SaathiVoice`) is an universal, face-to-face autonomous
bilingual voice companion designed for everyday cross-language
communication in India. It is **not** a sentence-by-sentence translator.
It runs a complete 3-stage autonomous proxy loop:

1.  **Stage 1 --- Natural Briefing:** Speak or type your goal, budget,
    and constraints in English / Hindi / Hinglish. Saathi dynamically
    builds a live mission brief: `objective`, `checklist` of practical
    items to verify, `hard_guardrails`, and `keyterms` to boost STT
    accuracy.
2.  **Stage 2 --- Autonomous Face-to-Face Proxy:** Turn the phone toward
    the local speaker (Telugu, Tamil, Kannada, Bengali, Marathi, Hindi).
    Saathi introduces itself warmly in their native script and voice,
    asks one crisp colloquial follow-up per turn, tracks answers on live
    Bento Fact Cards visible to you in English, and triggers a 1-tap
    decision sheet if a hard guardrail is crossed.
3.  **Stage 3 --- Friend-Style Debrief:** Once all facts are collected
    (or you tap **Wrap Up & Explain**), Saathi thanks the local speaker
    and switches back to your language to speak a warm 2-sentence
    summary and show a structured Takeaway Card.

------------------------------------------------------------------------

## Architecture Overview

    saathi/
    ├── backend/                      ← Python 3.11+ FastAPI real-time orchestrator
    │   ├── main.py                   ← Bidirectional WS /ws/session/{id} + REST /health /api/config
    │   ├── state_machine.py          ← TaskState, ChecklistItem, TakeawayData (Pydantic)
    │   ├── prompts.py                ← All LLM system prompts (briefing, proxy, debrief)
    │   ├── providers/
    │   │   ├── base.py               ← Abstract BaseVoiceProvider
    │   │   ├── sarvam_provider.py    ← saaras:v4 STT + sarvam-105b-conversations + bulbul:v4-flash WS TTS
    │   │   └── free_provider.py      ← Groq Whisper + Llama + Edge-TTS (zero-cost fallback)
    │   ├── requirements.txt
    │   └── .env.example
    └── frontend/                     ← React 19 + Vite + TypeScript + Tailwind CSS PWA
        ├── src/
        │   ├── App.tsx               ← Root screen router (Briefing / ActiveProxy / Takeaway)
        │   ├── types.ts              ← Shared TypeScript interfaces
        │   ├── hooks/
        │   │   └── useSaathiSession.ts ← Full WS session hook: VAD, PCM worklet, MSE audio, state
        │   └── components/
        │       ├── LanguageBridgeHeader.tsx  ← Language selector pill + latency badge
        │       ├── VoiceOrb.tsx              ← Real-time audio-reactive animated orb + waveform
        │       ├── BriefingScreen.tsx        ← Stage 1: voice/text brief + live mission card
        │       ├── ActiveProxyScreen.tsx     ← Stage 2: Bento fact cards + trust banner + controls
        │       ├── ApprovalSheet.tsx         ← Guardrail decision bottom sheet
        │       └── TakeawayScreen.tsx        ← Stage 3: summary card + replay + follow-up
        ├── public/
        │   ├── pcm-worklet.js        ← AudioWorkletProcessor: 16kHz resampling + PCM streaming
        │   └── manifest.webmanifest  ← PWA manifest
        ├── vite.config.ts            ← Vite + vite-plugin-static-copy (VAD WASM/ONNX assets)
        └── package.json

------------------------------------------------------------------------

## Dual-Mode Voice Architecture (`Free Tier` + `Sarvam Pro`)

Saathi supports two full-featured provider modes with the exact same
3-stage autonomous loop --- switchable via `.env` or live in the top
header pill (`🆓 Free Tier` / `⚡ Sarvam`):

  ------------------------------------------------------------------------------------
  Stage                   `VOICE_PROVIDER=free`        `VOICE_PROVIDER=sarvam`
                          (Default · Zero Cost)        (Production Indian Stack)
  ----------------------- ---------------------------- -------------------------------
  **STT**                 Groq                         `saaras:v4` · `mode=codemix` ·
                          `whisper-large-v3-turbo` (or `pcm_s16le` · dynamic
                          automatic browser Web Speech `keyterms`
                          API fallback when no Groq    
                          key is set)                  

  **LLM**                 Groq (`openai/gpt-oss-120b`  `sarvam-105b-conversations` ·
                          / `llama-3.3-70b-versatile`) `response_format=json_object`
                          or Google Gemini             
                          (`gemini-3-flash-preview` /  
                          `GEMINI_API_KEY`)            

  **TTS**                 Microsoft Edge-TTS           `bulbul:v4-flash` WebSocket
                          (`edge-tts` neural voices,   streaming · `<250ms TTFA`
                          zero API key) + browser      
                          `speechSynthesis` fallback   

  **Barge-In**            `asyncio` task cancel +      Same mechanism
                          client audio buffer flush    

  **Client VAD**          Silero VAD v5                Same mechanism
                          (`@ricky0123/vad-web`) + Web 
                          Audio RMS fallback           
  ------------------------------------------------------------------------------------

------------------------------------------------------------------------

## Quick Start (Zero Billing Free Tier)

### Prerequisites

-   **Python 3.11+** (tested on 3.14)
-   **Node.js 20+** (tested on 24)
-   Free API key from **[Groq](https://console.groq.com)** (recommended
    --- includes Whisper STT + fast LLM) and/or **[Google AI
    Studio](https://aistudio.google.com)** (`GEMINI_API_KEY`), or a
    **[Sarvam AI](https://dashboard.sarvam.ai)** key for Sarvam Pro
    mode.

------------------------------------------------------------------------

### 1. Backend

``` powershell
cd backend

# Create and activate virtual environment
python -m venv .venv
.venv\Scripts\activate            # Windows PowerShell
# source .venv/bin/activate       # macOS / Linux

# Install dependencies
pip install -r requirements.txt

# Configure your API keys
copy .env.example .env
notepad .env
```

**Edit `backend/.env`:**

``` dotenv
# Default: Free Tier (Zero billing — works immediately with Groq or Gemini)
VOICE_PROVIDER=free
GROQ_API_KEY=
# GEMINI_API_KEY=

# Optional: add your Sarvam key to unlock the ⚡ Sarvam Pro engine toggle
# SARVAM_API_KEY=
```

> **Tip:** If you set only `GEMINI_API_KEY` without `GROQ_API_KEY`,
> Saathi automatically engages browser **Web Speech API**
> (`stt_mode=browser`) and **Edge-TTS** so voice & proxy still work with
> zero paid APIs!

**Run the server:**

``` powershell
# From inside backend/ with .venv activated:
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Health check: `http://localhost:8000/health`

------------------------------------------------------------------------

### 2. Frontend

Open a **second terminal:**

``` powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in **Chrome** or **Edge** (mic access
requires localhost or HTTPS).

For mobile testing on the same LAN, use the IP address Vite prints
(e.g. `http://192.168.x.x:5173`) --- Chrome on Android supports mic over
LAN; Safari on iOS requires HTTPS.

------------------------------------------------------------------------

### 3. Using the App

1.  **Language Bridge pill** (top): Select your language (English /
    Hindi) → Target language (Telugu, Tamil, Kannada, Bengali, Marathi,
    Hindi)
2.  **Tap the Orb** and speak naturally: *"Ask the pharmacist for a
    non-drowsy cough syrup, check if it's under ₹150, and if they accept
    UPI."*
3.  The Live Brief card appears with goal, checklist, and guardrails →
    tap **Start Talking for Me**
4.  Hold/turn the phone toward the local person --- Saathi speaks first,
    listens, and updates Bento Cards in real time
5.  If a guardrail is crossed (e.g., price too high), an amber decision
    sheet slides up --- tap **Approve**, **Counter**, or **Decline**
6.  When done, tap **Wrap Up & Explain** --- Saathi thanks the local
    speaker and gives you a warm audio + card debrief

------------------------------------------------------------------------

### 4. Production Build (optional)

``` powershell
cd frontend
npm run build
# Output in frontend/dist/ — serve via nginx, Caddy, or Vercel
```

------------------------------------------------------------------------

## Configuration Reference

  -----------------------------------------------------------------------------
  Variable                Default                       Description
  ----------------------- ----------------------------- -----------------------
  `VOICE_PROVIDER`        `free`                        `free` (zero-billing
                                                        Groq/Gemini + Edge-TTS)
                                                        or `sarvam` (Sarvam
                                                        Pro); `VOICE_MODE`
                                                        alias supported

  `GROQ_API_KEY`          ---                           Free key from
                                                        console.groq.com
                                                        (enables cloud Whisper
                                                        STT + Groq LLM)

  `GROQ_STT_MODEL`        `whisper-large-v3-turbo`      Groq Whisper model

  `GROQ_LLM_MODEL`        `openai/gpt-oss-120b`         Groq LLM model
                                                        (auto-fallback
                                                        supported)

  `GEMINI_API_KEY`        ---                           Optional free key from
                                                        aistudio.google.com for
                                                        Gemini LLM

  `GEMINI_MODEL`          `gemini-3-flash-preview`      Google Gemini LLM model

  `SARVAM_API_KEY`        ---                           Enables `⚡ Sarvam Pro`
                                                        mode and UI engine
                                                        toggle

  `SARVAM_STT_MODEL`      `saaras:v4`                   Sarvam STT model

  `SARVAM_LLM_MODEL`      `sarvam-105b-conversations`   Sarvam chat model

  `SARVAM_TTS_MODEL`      `bulbul:v4-flash`             Sarvam TTS streaming
                                                        model

  `SARVAM_TTS_SPEAKER`    *(auto per lang)*             Override speaker
                                                        persona ID (must match
                                                        model)

  `HOST`                  `0.0.0.0`                     Uvicorn bind host

  `PORT`                  `8000`                        Uvicorn bind port

  `CORS_ORIGINS`          `http://localhost:5173,...`   Comma-separated CORS
                                                        allow-list
  -----------------------------------------------------------------------------

------------------------------------------------------------------------

## WebSocket Protocol (`/ws/session/{session_id}`)

### Client → Server

  --------------------------------------------------------------------------------------------------------------------------------
  Message                                                                          Type                    Description
  -------------------------------------------------------------------------------- ----------------------- -----------------------
  Binary `ArrayBuffer`                                                             PCM                     16kHz 16-bit mono raw
                                                                                                           audio frames from
                                                                                                           worklet

  `{"type":"set_languages","source_lang":"hi-IN","target_lang":"te-IN"}`           JSON                    Switch language pair

  `{"type":"start_briefing"}`                                                      JSON                    Begin recording user
                                                                                                           briefing

  `{"type":"end_briefing","text":"..."}`                                           JSON                    Stop briefing (optional
                                                                                                           text override)

  `{"type":"start_proxy"}`                                                         JSON                    Begin autonomous proxy
                                                                                                           after brief parsed

  `{"type":"end_local_turn"}`                                                      JSON                    Manual tap to end local
                                                                                                           speaker turn

  `{"type":"barge_in"}`                                                            JSON                    Interrupt agent speech
                                                                                                           immediately

  `{"type":"user_decision","decision":"approve\|counter\|decline","note":"..."}`   JSON                    Resolve guardrail
                                                                                                           approval

  `{"type":"force_complete"}`                                                      JSON                    Trigger debrief now

  `{"type":"replay_takeaway"}`                                                     JSON                    Re-speak debrief audio

  `{"type":"ask_followup","text":"..."}`                                           JSON                    Ask another question
                                                                                                           after takeaway

  `{"type":"reset_session"}`                                                       JSON                    Reset to IDLE
  --------------------------------------------------------------------------------------------------------------------------------

### Server → Client

  -----------------------------------------------------------------------
  Event type                          Description
  ----------------------------------- -----------------------------------
  `state_change`                      Full status update with `status`,
                                      `detail`, lang info, `banner`,
                                      `last_latency_ms`

  `brief_transcript`                  Live STT text from briefing audio

  `brief_parsed`                      Structured `objective`,
                                      `checklist`, `hard_guardrails`,
                                      `keyterms`

  `probing_update`                    Active checklist item being probed

  `fact_verified`                     A checklist item just got a
                                      verified answer

  `transcript_line`                   One line in the live dual-script
                                      conversation log

  `approval_required`                 Guardrail crossed --- approval
                                      context for decision sheet

  `takeaway_ready`                    Full debrief data: `headline`,
                                      `spoken_summary`, `takeaway_facts`,
                                      `action_advice`

  `tts_start` / `tts_end`             MP3 audio stream boundaries per
                                      turn (interleaved with binary
                                      chunks)

  `latency_update`                    Time-to-first-audio in ms

  `audio_flush`                       Signal to clear client playback
                                      buffers (barge-in / turn cancel)

  `error_toast`                       Non-fatal user-visible error
                                      message

  Binary                              Raw MP3 audio chunk for the current
                                      TTS turn
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## Hackathon Demo Tips

-   Use **`VOICE_PROVIDER=free`** for offline demo resilience (no Sarvam
    quota needed for the judge Q&A --- only Groq is needed)
-   Projected on stage: the Live Brief card and Bento Fact Cards update
    in real time as Saathi talks --- judges can see facts getting
    checked off live
-   Pre-load one of the example prompts (pharmacy / electrician / auto
    fare) for a smooth 90-second demo flow
-   The amber **Approval Sheet** spring animation is the most dramatic
    UI moment --- set up a demo where the price guardrail is crossed

------------------------------------------------------------------------

*Built with Sarvam AI · Groq · React 19 · FastAPI · Framer Motion* \#

 
