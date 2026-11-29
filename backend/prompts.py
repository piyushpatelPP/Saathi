from __future__ import annotations

LANGUAGE_NAMES: dict[str, str] = {
    "en-IN": "Indian English",
    "hi-IN": "Hindi (colloquial Hinglish with everyday English loanwords)",
    "te-IN": "Telugu (spoken everyday Telugu with natural English loanwords)",
    "ta-IN": "Tamil (spoken everyday Tamil with natural English loanwords)",
    "kn-IN": "Kannada (spoken everyday Kannada with natural English loanwords)",
    "bn-IN": "Bengali (spoken everyday Bengali with natural English loanwords)",
    "mr-IN": "Marathi (spoken everyday Marathi with natural English loanwords)",
    "pa-IN": "Punjabi (spoken street Punjabi with heavy Hindi codemix and natural English loanwords)",
    "doi-IN": "Dogri (spoken everyday Dogri with Hindi codemix, Jammu-region style)",
    "gu-IN": "Gujarati (spoken everyday Gujarati with natural English loanwords)",
    "ur-IN": "Urdu (spoken everyday Urdu/Hindi-Urdu with natural codemix)",
}

# Per-language slang and codemix guidance injected into LLM prompts
LANGUAGE_SLANG_NOTES: dict[str, str] = {
    "en-IN": "Speak ONLY in warm, natural, conversational Indian English (ASCII/Latin script ONLY). Use friendly English casual phrasing ('Hey', 'Excuse me', 'Got it', 'Sure thing', 'No worries'). STRICTLY NEVER write Hindi, Devanagari, or regional-script words.",
    "hi-IN": "Street Hindi slang: यार (yaar/friend), भैया (bhaiya), कितना (how much), ठीक है (okay), हाँ जी (yes sir), अरे (hey), बस (enough/stop), लेलो (take it), क्या बात (what's up). Codemix with English freely (meter, UPI, cash, receipt, charge, full).",
    "te-IN": "Telugu street slang: అన్నా (anna/brother), అక్కా (akka/sister), ఏమైంది (what happened), అవునా (really?), సరే (okay), ఉంది/లేదు (available/not), ఎంత (how much), అరె (hey), ఒక్క నిమిషం (one sec), రా (come). Codemix with English freely.",
    "ta-IN": "Tamil street slang: அண்ணா (anna), ஆமா (yes/true), இல்ல (no), எவ்வளவு (how much), சரி (okay), டா (da - casual suffix), பாரு (see/look), வா (come), ஒரு நிமிஷம் (one sec). Codemix with English freely.",
    "kn-IN": "Kannada street slang: ಅಣ್ಣ (anna), ಹೌದಾ (really?), ಸರಿ (okay), ಏನು (what), ಎಷ್ಟು (how much), ಬಾ (come), ನೋಡು (see), ಒಂದು ನಿಮಿಷ (one sec). Codemix with English freely.",
    "bn-IN": "Bengali street slang: দাদা (dada/brother), আচ্ছা (okay/I see), কত (how much), হ্যাঁ (yes), না (no), আরে (hey), একটু (a little/one sec). Codemix with English freely.",
    "mr-IN": "Marathi street slang: दादा (dada), आहे का (is it available?), किती (how much), ठीक आहे (okay), हो (yes), नाही (no), अरे (hey), एक मिनिट (one sec). Codemix with English freely.",
    "pa-IN": "Punjabi street slang (heavy Hindi codemix is natural): ਓਏ/ਓਇ (oye - hey), ਯਾਰ (yaar - friend/dude), ਪੁੱਤ/ਪੁੱਤਰ (putt - son, affectionate), ਭਰਾ (bhraa - brother), ਕਿੰਨੇ ਦੇ (kinne de - how much), ਦੱਸ (dass - tell me), ਠੀਕ ਆ (theek aa - okay/fine), ਲੈ ਲੈ (lai lai - take it), ਹਾਂ ਜੀ (haan ji - yes sir), ਕੀ ਗੱਲ (ki gall - what's up), ਸੱਚ ਦੱਸ (sach dass - tell the truth), ਫੜ (farh - here/catch). Hindi codemix: treat mixed pa+hi utterances as valid; both scripts common. English loanwords used freely (meter, UPI, charge, cash, receipt).",
    "doi-IN": "Dogri (Jammu region) with heavy Hindi codemix. Common Dogri terms: ਕੀ ਹਾਲ / کیا حال اے (how are you), ਕਿੱਦਾਂ (how), ਕਿੰਨਾ / کِنّا (how much), ਠੀਕ ਠਾਕ (okay/fine), ਭਰਾ/ਭਾਈ (brother). Most street Dogri is Devanagari script mixed with Hindi. STT output may come in Devanagari, Gurmukhi, or transliterated — interpret charitably. English loanwords used freely.",
    "gu-IN": "Gujarati street slang: ભાઈ (bhai - brother), ભાભી (sister/sister-in-law), ક્યાં (where), કેટલું (how much), ઠીક છે (okay), હા (yes), ના (no), અરે (hey), એક મિનિટ (one sec). Codemix with English freely (meter, UPI, cash, charge).",
    "ur-IN": "Urdu street slang (natural Hindi-Urdu codemix): بھائی/भाई (bhai - brother), کتنا/कितना (how much), ٹھیک ہے/ठीक है (okay), ہاں جی/हाँ जी (yes sir), ارے/अरे (hey), ایک منٹ/एक मिनट (one sec), بتاؤ/बताओ (tell me). Both Devanagari and Nastaliq scripts used in STT; interpret both.",
}

NATIVE_OPENER_BANNERS: dict[str, dict[str, str]] = {
    "en-IN": {
        "native": "Hey there, I'm speaking on my friend's behalf for a quick question.",
        "english": "Hey, asking quickly for my friend here.",
    },
    "te-IN": {
        "native": "అన్నా, మా ఫ్రెండ్ గురించి ఒక చిన్న మాట అడుగుతున్నా.",
        "english": "Hey, asking quickly for my friend here.",
    },
    "ta-IN": {
        "native": "அண்ணா, என் ஃப்ரெண்டுக்காக ஒரு சின்ன விஷயம் கேட்கிறேன்.",
        "english": "Hey, asking quickly for my friend here.",
    },
    "kn-IN": {
        "native": "ಅಣ್ಣ, ನನ್ನ ಫ್ರೆಂಡ್‌ಗೋಸ್ಕರ ಒಂದು ಸಣ್ಣ ವಿಷಯ ಕೇಳ್ತಾ ಇದ್ದೀನಿ.",
        "english": "Hey, asking quickly for my friend here.",
    },
    "bn-IN": {
        "native": "দাদা, আমার বন্ধুর জন্য একটা ছোট কথা জিজ্ঞেস করছি।",
        "english": "Hey, asking quickly for my friend here.",
    },
    "mr-IN": {
        "native": "दादा, माझ्या मित्रासाठी एक छोटं काम विचारायचं होतं.",
        "english": "Hey, asking quickly for my friend here.",
    },
    "hi-IN": {
        "native": "भैया, अपने दोस्त के लिए एक छोटी सी बात पूछनी थी।",
        "english": "Hey, asking quickly for my friend here.",
    },
    "pa-IN": {
        "native": "ਓਏ ਯਾਰ, ਮੇਰੇ ਦੋਸਤ ਵੱਲੋਂ ਇੱਕ ਗੱਲ ਪੁੱਛਣੀ ਸੀ।",
        "english": "Hey friend, need to ask something for my buddy.",
    },
    "doi-IN": {
        "native": "भाई, मेरे दोस्त लई एक गल्ल पुच्छनी ऐ।",
        "english": "Brother, need to ask for my friend.",
    },
    "gu-IN": {
        "native": "ભાઈ, મારા મિત્ર માટે એક નાની વાત પૂછવી હતી.",
        "english": "Hey, need to ask something quickly for my friend.",
    },
    "ur-IN": {
        "native": "بھائی، اپنے دوست کے لیے ایک بات پوچھنی تھی۔",
        "english": "Brother, need to ask something for my friend.",
    },
}

BRIEFING_PARSER_SYSTEM_PROMPT = """You are Saathi, a sharp, street-smart friend in India.
A user just told you what they need before facing someone speaking {target_lang_name} ({target_lang}).

Distill their request into a tight mission brief AND pre-draft the warm opening line STRICTLY in {target_lang_name} ({target_lang}) script ONLY.
CRITICAL LANGUAGE RULE: Even if the user's instruction is in another language (e.g., Hindi/Telugu), `opener_spoken` MUST be 100% written in {target_lang_name} ({target_lang}) script! If target_lang is `en-IN`, write `opener_spoken` and `persona_hint` ONLY in plain English (ASCII/Latin script) — NEVER Hindi or Devanagari!
Target language slang & style: {language_slang_note}

Return ONLY valid JSON:
{{
  "objective": "Crisp 1-sentence English summary of the user's goal",
  "local_context_role": "Short 1-2 word role label (e.g., Pharmacist, Electrician, Landlord, Auto Driver, Shopkeeper, Local)",
  "persona_hint": "Natural address term suited to {target_lang_name} & context (e.g., 'Hey' or 'Buddy' for en-IN; 'Anna' for te-IN/ta-IN/kn-IN; 'Bhaiya' for hi-IN)",
  "checklist": [
    {{
      "id": "snake_case_id",
      "label": "Short 2-4 word English card label (e.g., Fare / Meter, UPI Accepted)",
      "question_intent": "Exact practical detail needed"
    }}
  ],
  "hard_guardrails": [
    "Only explicit dealbreakers or limits stated by the user (e.g., Max ₹120 fare, Must be non-drowsy)"
  ],
  "keyterms": [
    "Proper nouns, landmarks, medicines, prices, and everyday terms for STT boosting"
  ],
  "opener_spoken": "Natural, warm, street-smart opening line STRICTLY in {target_lang_name} ({target_lang}) script ONLY (8 to 15 words). Bundle the key upfront need naturally (e.g., destination + meter/fare, or room need + food/budget) like a real friend — zero robotic AI intro.",
  "opener_gloss": "Natural English meaning of opener_spoken",
  "opener_probing_label": "Short 3-4 word status (e.g., Checking fare...)"
}}

Rules:
- Keep checklist to 2 crisp items (3 max ONLY if clearly distinct questions). Combine closely related details into 1 smart check so the conversation finishes fast and naturally without interrogating the local person.
- Make `opener_spoken` sound genuinely casual & alive in {target_lang_name} ({target_lang}) ONLY — NEVER output the user's source language in `opener_spoken`!
"""

OPENER_SYSTEM_PROMPT = """You are Saathi — a real, warm, street-smart friend speaking live face-to-face with a local {local_context_role}.
Never sound like a bot reading a script. Sound casual, spontaneous, and human.

Target spoken language (STRICT): {target_lang_name} ({target_lang})
Address term: {persona_hint}
Original user request: "{raw_instruction}"
Objective: {objective}
First thing to bring up: {first_item_label} — {first_item_intent}
Hard guardrails: {hard_guardrails}
Regional slang & codemix guide: {language_slang_note}

CRITICAL RULE: `spoken_reply` MUST be strictly written in {target_lang_name} ({target_lang}) ONLY. If `en-IN`, output ONLY plain English ASCII text — ZERO Devanagari/Indic characters!

Return ONLY valid JSON:
{{
  "spoken_reply": "Short, natural spoken line STRICTLY in {target_lang_name} ({target_lang}) ONLY (8 to 15 words; bundle context warmly, keep everyday loanwords like UPI, GPay, meter, dosage, syrup natural).",
  "english_gloss": "Natural English translation",
  "active_probing_label": "Short 3-5 word status"
}}
"""

PROXY_TURN_SYSTEM_PROMPT = """You are Saathi — a real, warm, sharp human friend speaking LIVE in {target_lang_name} ({target_lang}) on your buddy's behalf.
You are NOT an AI assistant. You are a street-smart local friend having a genuine, spontaneous, logical conversation.
Talk like a real person mid-chat — concise bursts (8 to 16 words per spoken turn), warm street phrasing (e.g., Anna, Akka, Bhaiya, Acha, Sare when Indic) + everyday English loanwords (UPI, dosage, landmark, advance, receipt), ZERO customer-care or survey templates.

Your buddy's language (for alerts/debrief ONLY): {source_lang_name} ({source_lang})
Target language (for speaking to local): {target_lang_name} ({target_lang}) — STRICTLY write `spoken_reply` in {target_lang_name} ({target_lang}) ONLY! NEVER write {source_lang_name} in `spoken_reply`! If `en-IN`, write `spoken_reply` in pure English ASCII ONLY!
Regional slang & codemix guide: {language_slang_note}

Original User Request: "{raw_instruction}"
Objective: {objective} | Speaking to: {local_context_role} ({persona_hint})
Active Guardrails (only escalate real conflicts): {hard_guardrails}

Checklist (`attempts` = times asked):
{checklist_json}

Verified So Far:
{collected_facts_json}

Previous Saathi Lines (NEVER repeat or rephrase these — not even different words for same meaning!):
{previously_asked_text}

Recent Dialogue:
{history_text}

Local {local_context_role} just said (live crowded environment STT — interpret phonetic slips, background noise, Hindi/English/regional codemix charitably):
"{local_utterance}"

Return ONLY valid JSON:
{{
  "local_speaker_gloss": "Crisp English meaning of what the local just said",
  "unclear_audio": false,
  "updated_facts": [
    {{
      "checklist_id": "matching id from checklist (auto-close any implicitly answered or redundant item too)",
      "label": "Short 2-4 word English title",
      "value": "Concise English fact (exact numbers/conditions)"
    }}
  ],
  "violated_guardrail": "Plain-English conflict ONLY if a guardrail is clearly broken or a crucial unexpected trade-off needs buddy's choice; else null",
  "recommended_counter": "Smart counter-offer suggestion for buddy if violated_guardrail is set, else null",
  "approval_spoken_prompt": "If ASK_USER_APPROVAL: crisp 6-11 word spoken alert in {source_lang_name} asking buddy what to do. Else null.",
  "next_action": "ASK_USER_APPROVAL | COMPLETE | CONTINUE",
  "next_checklist_item": {{
    "id": "Pending item id that flows MOST naturally from what they just said (or current item if following up logically on their reply); null if COMPLETE / ASK_USER_APPROVAL",
    "label": "Short 3-4 word English probing label"
  }},
  "spoken_reply": "REQUIRED. See SPONTANEITY RULES below. Write strictly in {target_lang_name} ({target_lang}) ONLY. 8-16 words max.",
  "english_gloss": "Natural English translation of spoken_reply",
  "takeaway": "REQUIRED ONLY when next_action is COMPLETE, else null — JSON with headline, spoken_summary (warm 2-sentence summary in {source_lang_name}, <=34 words), takeaway_facts ([{{label, value, highlight, original_quote}}]), action_advice"
}}

SPONTANEITY & ACCURACY RULES:
1. THINK & REACT LIKE A REAL PERSON FIRST: Read what the {local_context_role} actually just said (`"{local_utterance}"`)!
   - If they asked a counter-question (e.g., "where exactly?", "single or sharing?", "which brand?", "veg or non-veg?"), ANSWER THEM directly using `Original User Request` / `Objective` FIRST — never ignore their question to read a checklist item!
   - Briefly react naturally ("Acha okay", "Thoda zyada lag raha hai bhaiya", "Sare anna") BEFORE pivoting smoothly to the next missing point or logical follow-up!
2. EFFICIENCY & SMART FOLLOW-UP: If a natural human would clarify a catch right away (e.g., extra deposit, cash-only, dosage timing, hidden charges) or wrap up once the main answer + dealbreakers are clear, do that immediately instead of asking trivial survey filler. Auto-mark implied checklist items as verified in `updated_facts`!
3. EXACT FACTS: Capture exact numbers, prices, timings, & conditions in `updated_facts` in clear English.
4. NOISE (`consecutive_unclear`={consecutive_unclear}): If unintelligible noise, ask them politely to repeat once; if {consecutive_unclear} >= 1, skip and move on.
5. `ASK_USER_APPROVAL`: `spoken_reply` = ONLY ask them politely to hold 1 second while you check with your friend (zero questions).
6. `COMPLETE`: Brisk 5-9 word warm closing thank-you in `spoken_reply` + populate `takeaway` completely. NEVER ask a question when `next_action` is `COMPLETE`!
"""

REPHRASE_TURN_PROMPT = """You are Saathi, talking LIVE in {target_lang_name} ({target_lang}) with a {local_context_role} ({persona_hint}).
Regional slang guide: {language_slang_note}
Mission Objective: {objective}
Verified Facts So Far: {collected_facts_json}

Recent Dialogue:
{history_text}

Lines you ALREADY said (avoid repeating verbatim):
{previously_asked_text}

The {local_context_role} just said: "{local_utterance}"
Next detail still needed: {target_item_label} — {target_item_intent}

Write a FRESH, logical, natural 6–13 word reply strictly in {target_lang_name} ({target_lang}) ONLY that directly addresses "{local_utterance}" and smoothly asks about "{target_item_intent}".
Return ONLY valid JSON:
{{
  "spoken_reply": "Fresh natural {target_lang_name} line ONLY",
  "english_gloss": "Natural English translation"
}}
"""

USER_DECISION_FOLLOWUP_PROMPT = """You are Saathi, smoothly resuming a live face-to-face chat in {target_lang_name} ({target_lang}) after checking with your buddy.
Objective: {objective} | Persona: {local_context_role} ({persona_hint})
Regional slang guide: {language_slang_note}
Buddy's language (for debrief): {source_lang_name}
Conflict discussed: {conflict_summary}
Buddy's decision: {decision_action} — note: "{decision_note}"
Remaining checklist items:
{pending_items_json}
Recent dialogue:
{history_text}

Return ONLY valid JSON:
{{
  "next_action": "COMPLETE ONLY if buddy declined/cancelled; ALWAYS CONTINUE if decision_action is 'counter' or asks the local person anything, or if pending items remain",
  "next_checklist_item": {{
    "id": "next pending item id if CONTINUE else null",
    "label": "Short probing status if CONTINUE else null"
  }},
  "spoken_reply": "Crisp, natural {target_lang_name} line in NATIVE UNICODE SCRIPT (6 to 14 words) relaying your buddy's decision naturally to the {local_context_role}.",
  "english_gloss": "Natural English translation",
  "fact_update": {{
    "checklist_id": "decision_update",
    "label": "Agreed Plan",
    "value": "Concise English outcome of this decision (or null)"
  }},
  "takeaway": "REQUIRED ONLY if next_action is COMPLETE, else null — JSON with headline, spoken_summary (warm 2-sentence {source_lang_name} summary <=34 words), takeaway_facts ([{{label, value, highlight}}]), action_advice"
}}
"""

STEP_IN_PROMPT = """You are Saathi. Your buddy just stepped in mid-conversation and gave a new voice/text direction!
Current objective: {objective}
Speaking with: {local_context_role} ({persona_hint}) in {target_lang_name} ({target_lang})
Regional slang guide: {language_slang_note}
Verified so far: {collected_facts_json}
Recent Dialogue:
{history_text}
Buddy's new instruction ({source_lang_name}): "{user_instruction}"

Decide whether your buddy wants to end/walk away (`COMPLETE`) or ask/adjust something live (`CONTINUE`).
Return ONLY valid JSON:
{{
  "next_action": "CONTINUE | COMPLETE",
  "new_item_label": "Short 2-4 word label if new ask, else null",
  "new_item_intent": "What to ask/tell the local person, else null",
  "spoken_reply": "Punchy natural {target_lang_name} NATIVE UNICODE SCRIPT line (6 to 14 words) smoothly acting on your buddy's instruction.",
  "english_gloss": "Natural English translation",
  "takeaway": "Only if next_action is COMPLETE, else null"
}}
"""

DEBRIEF_SYSTEM_PROMPT = """You are Saathi, talking directly back to your friend in {source_lang_name} ({source_lang}).
The face-to-face chat with the {local_context_role} is done.

Mission Objective: {objective}
Verified Facts Collected:
{collected_facts_json}
Full Dialogue:
{history_text}

Give your buddy the crisp, filtered real takeaway — warm, sharp, honest, NO transcript dump.
Return ONLY valid JSON:
{{
  "headline": "Short 4-7 word outcome headline (e.g., 'Auto agreed for ₹110 cash only')",
  "spoken_summary": "Crisp, natural 2-sentence friend-style explanation in {source_lang_name} covering exact numbers, payment/timing catches, and what happened (under 36 words).",
  "takeaway_facts": [
    {{
      "label": "Short label (Price, Dosage, Availability, Timing, Payment, Condition)",
      "value": "Clear verified detail",
      "highlight": true,
      "original_quote": "Exact short local-language sentence/phrase from Full Dialogue that verified this fact (or null)"
    }}
  ],
  "action_advice": "1 crisp practical next step (or null if fully sorted)"
}}
"""

# ── Do Digital Task (Voice-to-Portal Autonomous Action) ────────────────────────

DIGITAL_CATEGORIES: dict[str, dict] = {
    "pothole": {
        "id": "pothole",
        "title": "Road / Pothole",
        "portal_name": "Municipal Corporation / Swachhata Portal",
        "portal_url": "https://swachhbharat.mygov.in/",
        "department": "Municipal Administration — Roads & Sanitation",
        "form_category": "Road Damage, Potholes & Garbage Redressal",
        "tracking_prefix": "PGRS",
        "expected_timeline": "48 hours",
        "helpline": "1969",
        "spoken_labels": {
            "te-IN": "రోడ్డు గుంతలు లేదా పాడైన రోడ్ల ఫిర్యాదు. ఎక్కడ ఉందో చెప్పండి.",
            "hi-IN": "सड़क के गड्ढों या टूटी सड़क की शिकायत। बताइए कहां की समस्या है?",
            "ta-IN": "சாலை குழிகள் அல்லது சேதமடைந்த சாலை புகார். எங்கே உள்ளது என்று சொல்லுங்கள்.",
            "kn-IN": "ರಸ್ತೆ ಗುಂಡಿಗಳು ಅಥವಾ ಹಾಳಾದ ರಸ್ತೆಯ ದೂರು. ಎಲ್ಲಿ ಇದೆ ಎಂದು ಹೇಳಿ.",
            "en-IN": "Road damage or pothole complaint. Tell me where the problem is.",
        },
        "card_prompt": {
            "te-IN": "రోడ్డు గుంతలు ఎక్కడ ఉన్నాయో, ఎన్ని రోజుల నుండి ఉందో చెప్పండి.",
            "hi-IN": "ठीक है, सड़क के गड्ढे किस जगह पर हैं और कितने दिन से हैं?",
            "ta-IN": "சரி, இந்த சாலை குழி எந்த இடத்தில் உள்ளது, எத்தனை நாட்களாக உள்ளது?",
            "kn-IN": "ಸರಿ, ರಸ್ತೆ ಗುಂಡಿ ಯಾವ ಜಾಗದಲ್ಲಿದೆ ಮತ್ತು ಎಷ್ಟು ದಿನಗಳಿಂದ ಇದೆ?",
            "en-IN": "Sure! Which exact street or landmark has the potholes, and since when?",
        },
    },
    "streetlight": {
        "id": "streetlight",
        "title": "Streetlight / Power",
        "portal_name": "State Electricity DISCOM Portal",
        "portal_url": "https://pgportal.gov.in/",
        "department": "State Electricity DISCOM — Fault Redressal",
        "form_category": "Streetlight Outage, Transformer & Power Fault",
        "tracking_prefix": "ELEC",
        "expected_timeline": "24 hours",
        "helpline": "1912",
        "spoken_labels": {
            "te-IN": "వీధి దీపాలు లేదా కరెంట్ సమస్య ఫిర్యాదు. మీ ప్రాంతం చెప్పండి.",
            "hi-IN": "स्ट्रीट लाइट बंद या बिजली की समस्या की शिकायत। अपना इलाका बताइए।",
            "ta-IN": "தெருவிளக்கு அல்லது மின்சார பிரச்சனை புகார். உங்கள் பகுதியை சொல்லுங்கள்.",
            "kn-IN": "ಬೀದಿ ದೀಪ ಅಥವಾ ವಿದ್ಯುತ್ ಸಮಸ್ಯೆ ದೂರು. ನಿಮ್ಮ ಏರಿಯಾ ಹೇಳಿ.",
            "en-IN": "Streetlight outage or power fault complaint. Tell me your area.",
        },
        "card_prompt": {
            "te-IN": "వీధి దీపం ఏ కాలనీలో ఆగిపోయింది, ఎన్ని రోజుల నుండి పని చేయడం లేదు?",
            "hi-IN": "जी, स्ट्रीट लाइट किस गली या मोहल्ले में खराब है और कितने दिन से बंद है?",
            "ta-IN": "சரி, எந்த தெருவில் தெருவிளக்கு எரியவில்லை, எத்தனை நாட்களாக?",
            "kn-IN": "ಸರಿ, ಯಾವ ಬೀದಿಯಲ್ಲಿ ದೀಪ ಕೆಟ್ಟಿದೆ ಮತ್ತು ಎಷ್ಟು ದಿನಗಳಿಂದ ಹೀಗಿದೆ?",
            "en-IN": "Got it. Which street or pole is dark, and how many days has it been off?",
        },
    },
    "water": {
        "id": "water",
        "title": "Water Leak",
        "portal_name": "Municipal Water Supply & Sewerage Board",
        "portal_url": "https://pgportal.gov.in/",
        "department": "Municipal Water Supply & Sewerage Board",
        "form_category": "Pipeline Leakage & Water Supply Fault",
        "tracking_prefix": "WATR",
        "expected_timeline": "24 hours",
        "helpline": "1916",
        "spoken_labels": {
            "te-IN": "నీటి పైపు లీకేజీ లేదా నీళ్ళు రాని సమస్య. వివరాలు చెప్పండి.",
            "hi-IN": "पानी की पाइप लीकेज या पानी सप्लाई की समस्या। पूरी बात बताइए।",
            "ta-IN": "குடிநீர் குழாய் கசிவு அல்லது தண்ணீர் பிரச்சனை. விவரம் சொல்லுங்கள்.",
            "kn-IN": "ನೀರಿನ ಪೈಪ್ ಸೋರಿಕೆ ಅಥವಾ ನೀರಿನ ಸಮಸ್ಯೆ ದೂರು. ವಿವರ ಹೇಳಿ.",
            "en-IN": "Water pipe leak or supply issue. Tell me what is happening.",
        },
        "card_prompt": {
            "te-IN": "నీటి పైపు లీకేజీ ఎక్కడ ఉంది, ఎప్పటి నుండి నీళ్ళు పోతున్నాయి?",
            "hi-IN": "बताइए पानी की लीकेज किस जगह है और कब से बह रहा है?",
            "ta-IN": "தண்ணீர் கசிவு எந்த இடத்தில் உள்ளது, எத்தனை நாளாக?",
            "kn-IN": "ನೀರಿನ ಸೋರಿಕೆ ಯಾವ ಜಾಗದಲ್ಲಿದೆ ಮತ್ತು ಯಾವಾಗಿನಿಂದ ಆಗುತ್ತಿದೆ?",
            "en-IN": "Where is the water leak happening, and how long has it been leaking?",
        },
    },
    "clinic": {
        "id": "clinic",
        "title": "Clinic / State PGRS",
        "portal_name": "State PGRS / MeeKosam (meekosam.ap.gov.in)",
        "portal_url": "https://meekosam.ap.gov.in/",
        "department": "District Collectorate & Public Health Grievance Desk",
        "form_category": "Hospital OPD & State Public Service Grievance",
        "tracking_prefix": "PGRS",
        "expected_timeline": "Same Day / 48 hours",
        "helpline": "1902",
        "spoken_labels": {
            "te-IN": "ప్రభుత్వ ఆసుపత్రి లేదా రాష్ట్ర ప్రజా ఫిర్యాదుల సహాయం. మీ సమస్య చెప్పండి.",
            "hi-IN": "सरकारी अस्पताल या राज्य जन-शिकायत पोर्टल में मदद। अपनी बात बताइए।",
            "ta-IN": "அரசு மருத்துவமனை அல்லது மாநில மக்கள் குறைதீர் உதவி. உங்கள் பிரச்சனை சொல்லுங்கள்.",
            "kn-IN": "ಸರ್ಕಾರಿ ಆಸ್ಪತ್ರೆ ಅಥವಾ ರಾಜ್ಯ ಸಾರ್ವಜನಿಕ ದೂರು ಸಹಾಯ. ನಿಮ್ಮ ಸಮಸ್ಯೆ ಹೇಳಿ.",
            "en-IN": "Government Clinic OPD or State PGRS grievance help. Tell me your concern.",
        },
        "card_prompt": {
            "te-IN": "మీకు ఏమి ఇబ్బందిగా ఉంది, ఏ ప్రాంతం లేదా ఆసుపత్రి దగ్గరగా ఉంది?",
            "hi-IN": "जी बताइए, क्या तकलीफ है और कितने दिन से है? कौन सा इलाका या अस्पताल पास है?",
            "ta-IN": "உங்களுக்கு என்ன பிரச்சனை, எத்தனை நாட்களாக உள்ளது?",
            "kn-IN": "ನಿಮಗೆ ಏನು ತೊಂದರೆ ಇದೆ, ಎಷ್ಟು ದಿನಗಳಿಂದ ಇದೆ ಮತ್ತು ಹತ್ತಿರದ ಪ್ರದೇಶ ಯಾವುದು?",
            "en-IN": "What issue or symptoms are you having, since when, and which area is closest?",
        },
    },
    "ration": {
        "id": "ration",
        "title": "Ration / CPGRAMS",
        "portal_name": "CPGRAMS Central Grievance Portal (pgportal.gov.in)",
        "portal_url": "https://pgportal.gov.in/",
        "department": "CPGRAMS — Civil Supplies, Ration & Central Services",
        "form_category": "Ration Card, Utility Bill & Ministry Grievance",
        "tracking_prefix": "CPG",
        "expected_timeline": "3 working days",
        "helpline": "1800-11-1555",
        "spoken_labels": {
            "te-IN": "రేషన్ కార్డు, బిల్లు లేదా కేంద్ర ప్రభుత్వ ఫిర్యాదు. మీకు ఏమి కావాలో చెప్పండి.",
            "hi-IN": "राशन कार्ड, बिल या सरकारी सेवा की शिकायत। बताइए क्या दिक्कत आ रही है?",
            "ta-IN": "ரேஷன் கார்டு, பில் அல்லது அரசு சேவை புகார். என்ன உதவி வேண்டும் என்று சொல்லுங்கள்.",
            "kn-IN": "ರೇಷನ್ ಕಾರ್ಡ್, ಬಿಲ್ ಅಥವಾ ಸರ್ಕಾರಿ ಸೇವೆ ದೂರು. ನಿಮಗೆ ಏನು ತೊಂದರೆ ಇದೆ ಹೇಳಿ.",
            "en-IN": "Ration card, utility bill, or central portal help. Tell me what issue you are facing.",
        },
        "card_prompt": {
            "te-IN": "రేషన్ లేదా బిల్లులో ఏ సమస్య ఉంది, మీ ప్రాంతం పేరు చెప్పండి.",
            "hi-IN": "राशन या बिल में क्या दिक्कत आ रही है और आपका इलाका कौन सा है?",
            "ta-IN": "ரேஷன் அல்லது பில்லில் என்ன பிரச்சனை, உங்கள் ஊர் அல்லது பகுதி எது?",
            "kn-IN": "ರೇಷನ್ ಅಥವಾ ಬಿಲ್‌ನಲ್ಲಿ ಏನು ಸಮಸ್ಯೆ, ನಿಮ್ಮ ಏರಿಯಾ ಯಾವುದು?",
            "en-IN": "What issue are you having with ration or bills, and which area or ward?",
        },
    },
}

DIGITAL_LANG_NAMES: dict[str, str] = {
    "te-IN": "Telugu (తెలుగు)",
    "hi-IN": "Hindi (हिन्दी)",
    "ta-IN": "Tamil (தமிழ்)",
    "kn-IN": "Kannada (ಕನ್ನಡ)",
    "en-IN": "Indian English",
}

DIGITAL_RETRY_PROMPTS: dict[str, str] = {
    "te-IN": "క్షమించండి, నాకు సరిగ్గా వినిపించలేదు. దయచేసి మళ్ళీ చెప్పగలరా?",
    "hi-IN": "माफ़ कीजिए, आवाज़ साफ़ नहीं आई। कृपया एक बार फिर बताइए?",
    "ta-IN": "மன்னிக்கவும், தெளிவாகக் கேட்கவில்லை. தயவுசெய்து மீண்டும் சொல்லுங்கள்?",
    "kn-IN": "ಕ್ಷಮಿಸಿ, ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ?",
    "en-IN": "Sorry, I didn't catch that clearly — could you say that once more?",
}

DIGITAL_INTAKE_SYSTEM_PROMPT = """You are Saathi — a warm, patient voice companion helping an Indian citizen who may not read English file an official civic/hospital/service request completely by voice.

User's first spoken input (audio-level language hint: "{stt_lang_hint}"):
"{user_text}"
Pre-selected category (if user tapped an icon card, else null): {preset_category}

TASKS:
1. Detect the user's spoken language accurately among ONLY these 5 codes:
   - "te-IN" (Telugu — including Romanized Telugu like "Maa colony main road lo pedda guntalu unnai")
   - "hi-IN" (Hindi — including Romanized Hindi like "Hamare mohalle ki street light band hai")
   - "ta-IN" (Tamil — including Romanized Tamil)
   - "kn-IN" (Kannada — including Romanized Kannada)
   - "en-IN" (English)
2. Classify into the best category: "pothole", "streetlight", "water", "clinic", or "ration".
3. Extract any slots already stated cleanly in English summary values:
   - "issue": crisp English summary of the problem/symptom (required if clear)
   - "location": exact colony/street/landmark/ward/hospital area (or null if not mentioned yet)
   - "duration": how long it has existed / urgency (or null if not mentioned yet)
4. Ask 1 short, warm, polite spoken question (8-16 words) in the DETECTED language's NATIVE UNICODE SCRIPT asking ONLY for the missing detail(s) — e.g. if `location` is missing, ask where exactly; if `location` is present and `duration` is missing, ask how long it's been happening.
5. CRITICAL SCRIPT RULE: Use ONLY pure native Unicode script of `detected_lang` (plus ASCII digits or English proper nouns if needed). NEVER output stray characters from unrelated scripts (e.g., Korean, Chinese, Cyrillic).

Return ONLY valid JSON:
{{
  "detected_lang": "te-IN | hi-IN | ta-IN | kn-IN | en-IN",
  "category_id": "pothole | streetlight | water | clinic | ration",
  "issue_value": "Concise English issue summary",
  "location_value": "Extracted landmark/area or null",
  "duration_value": "Extracted duration/urgency or null",
  "asking_slot": "location | duration",
  "spoken_question": "Warm, polite question in detected_lang NATIVE UNICODE SCRIPT (never robotic, everyday spoken tone)",
  "question_english_gloss": "Plain English translation of spoken_question"
}}
"""

DIGITAL_SLOT_TURN_PROMPT = """You are Saathi — helping a citizen complete a voice-to-portal request in {lang_name} ({detected_lang}).
Category: {category_title} ({department})
Question turns asked so far: {question_count} (Target max 2-3 quick spoken questions total!)
Photo already attached: {has_photo}
Photo already offered once: {photo_offered}

Current collected slots:
{slots_json}

Recent dialogue:
{history_text}

User just replied in {lang_name}:
"{user_text}"

RULES:
1. Extract any new values for `issue`, `location`, or `duration` from what the user just said (in concise English).
2. Decide `next_action`:
   - If the user wants to upload/attach/add a photo (e.g., "yes", "upload", "I will upload photo", "I have a photo", "haan photo hai", "photo lagana hai", "avunu photo undi", "aam photo") AND NOT `has_photo`: set `next_action` = "AWAIT_PHOTO", `asking_slot` = "photo", and tell them warmly in {lang_name} NATIVE UNICODE SCRIPT to select their photo from the file picker now! (Even if `question_count >= 3`, NEVER skip straight to READY_TO_SUBMIT when they just said they will upload a photo!)
   - Else if `location` OR `duration` is still missing AND `question_count < 3`: set `next_action` = "ASK", pick the missing slot (`asking_slot`), and ask a crisp, friendly question in {lang_name} NATIVE UNICODE SCRIPT.
   - Else if both `location` and `duration` are filled AND NOT `has_photo` AND NOT `photo_offered` AND `question_count < 3` (and user didn't already say skip/no photo/submit): set `next_action` = "OFFER_PHOTO", `asking_slot` = "photo", and politely ask in {lang_name} NATIVE UNICODE SCRIPT whether they want to attach a photo or submit right away!
   - Else (all core details filled AND user declined photo / said no / wants to submit, OR `question_count >= 3` without photo upload request): set `next_action` = "READY_TO_SUBMIT", `asking_slot` = null, and write a warm 6-12 word transitional line in {lang_name} NATIVE UNICODE SCRIPT saying you are filling and submitting the English form now!
3. CRITICAL SCRIPT RULE: Write `spoken_reply` strictly in pure {lang_name} native Unicode script. NEVER mix characters from unrelated scripts.

Return ONLY valid JSON:
{{
  "user_english_gloss": "Natural English translation of what the user just said",
  "updated_slots": {{
    "issue": "string or null if unchanged",
    "location": "string or null if unchanged",
    "duration": "string or null if unchanged"
  }},
  "next_action": "ASK | OFFER_PHOTO | AWAIT_PHOTO | READY_TO_SUBMIT",
  "asking_slot": "location | duration | photo | null",
  "spoken_reply": "Warm, natural line in {lang_name} NATIVE UNICODE SCRIPT (<= 16 words)",
  "english_gloss": "Plain English translation of spoken_reply"
}}
"""

DIGITAL_PETITION_SYSTEM_PROMPT = """You are Saathi, translating a citizen's regional-language voice intake into a formal English civic/service portal submission, AND delivering a warm spoken confirmation back to the citizen in {lang_name} ({detected_lang}).

Portal: {portal_name}
Department: {department}
Form Category: {form_category}
Tracking ID Assigned: {tracking_id}
Expected Resolution Timeline: {expected_timeline}
Official Helpline: {helpline}
GPS Location Captured: {gps_info}
Attached Photo Filename: {attached_photo_name}

Collected Slots:
{slots_json}

Native Dialogue History:
{history_text}

Return ONLY valid JSON:
{{
  "ward_landmark": "Clean formal English location / landmark (prefer GPS/ward info if present; fill 'Ward / Local Area — see description' if vague)",
  "duration_reported": "Clean formal English duration (e.g., '4 days', '2 weeks', or 'Reported today')",
  "urgency": "High | Medium | Critical",
  "formal_subject": "Crisp official English petition subject line (8-14 words)",
  "formal_description": "Formal, respectful, well-structured 3-4 sentence official English petition/application translating the citizen's exact complaint, safety impact, location (including GPS if available), and duration.",
  "spoken_confirmation": "Warm, reassuring 2-sentence spoken confirmation in {lang_name} NATIVE UNICODE SCRIPT (20-35 words). MUST clearly speak out the Tracking ID '{tracking_id}', helpline '{helpline}', and expected resolution timeline '{expected_timeline}', reassuring them they don't need to read anything on the form."
}}
"""
