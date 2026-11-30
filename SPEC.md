# Nenapu (ನೆನಪು) — Product Spec v1 (hackathon prototype)

## One line
A daily Kannada voice check-in **phone call** for elderly parents living alone. The parent just talks. The son/daughter in the city gets a clear summary and urgent alerts.

## Users
1. **Parent (primary voice user):** 60+, lives in a town (Mandya, Hubballi…), speaks Kannada (often mixed with English words: "BP tablet", "sugar"), may not read, may only have a basic phone. Never sees a screen in the real product — only a phone call.
2. **Child (family user):** 25–40, works in Bangalore/another city, sets up the parent and reads the dashboard / WhatsApp summary.

## Hackathon build rules (MUST pass)
- Public GitHub repo, `docker-compose.yml`, host port **3001** (`"3001:3000"`, container listens on 3000) → `docker compose up` shows the app home page at http://localhost:3001.
- Starts and shows main screen with **no keys and no `.env`**. Features needing keys show "key not set".
- `.env.example` with placeholders.
- 300+ lines of our own code (we will have far more).

## Tech (decided)
- Node 20 + Express, **no build step**, vanilla HTML/CSS/JS frontend in `public/`. Few dependencies (express only, + node built-ins). Node's built-in `fetch` for optional APIs.
- Storage: JSON file at `DATA_DIR` (default `./data`) `db.json`, created + seeded on first start. Docker volume mounts `/app/data`.
- Voice in (prototype): browser Web Speech API, `lang = 'kn-IN'` (Chrome, no key). Optional server STT via Sarvam if `SARVAM_API_KEY`.
- Voice out priority: (1) recorded clip for that prompt (Voice Studio) → (2) server TTS via Sarvam if key → (3) browser `speechSynthesis` with a `kn` voice if present → (4) captions only + small note "No Kannada voice on this browser — record prompts in Voice Studio".
- Understanding: **built-in rule-based engine** (always works, offline). Keys are ignored unless `NENAPU_ENABLE_KEYS=1` (docker-compose passes none). Only with that opt-in and `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` set, open answers (wellbeing) are also sent to the LLM for extraction, with 6s timeout and fallback to rules on any error. Never block the call on the LLM.
- Telephony (real phone calls): `TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN`/`TWILIO_FROM_NUMBER` or Exotel. In prototype the endpoint returns 501 with "Telephony key not set". The browser **simulated call** is the demo.

## Call flow (server-side state machine, `src/engine/`)
Prompts live in `src/locales/kn.json` (Kannada text + English caption) keyed by clip id. Names may appear in captions, but recorded clips must be name-free generic lines.

1. `greeting` — "ನಮಸ್ಕಾರ! ನಾನು ನೆನಪು. ನಿಮ್ಮ ಮಗ/ಮಗಳ ಕಡೆಯಿಂದ ನಿಮ್ಮನ್ನ ವಿಚಾರಿಸೋಕೆ ಕರೆ ಮಾಡಿದ್ದೀನಿ." then immediately next turn (expect none → client auto-advances).
2. For each medicine slot the parent has, in order morning/afternoon/night (only slots that exist): `med_morning` / `med_afternoon` / `med_night` — "ಬೆಳಿಗ್ಗೆಯ ಮಾತ್ರೆ ತಗೊಂಡ್ರಾ?" (yes/no). If **no** / forgot → `med_remind` "ಪರವಾಗಿಲ್ಲ, ದಯವಿಟ್ಟು ಈಗ ತಗೊಳ್ಳಿ. ನಾನು ಮಗನಿಗೆ ತಿಳಿಸ್ತೀನಿ." and mark taken=false.
3. `food` — "ಇವತ್ತು ತಿಂಡಿ / ಊಟ ಆಯ್ತಾ?" (yes/no)
4. `wellbeing` — "ಇವತ್ತು ಹೇಗಿದ್ದೀರಾ? ಏನಾದ್ರೂ ತೊಂದರೆ ಇದೆಯಾ?" (open). Extract mood + concerns.
5. If a non-urgent concern found → `followup_since` "ಎಷ್ಟು ದಿನದಿಂದ ಹೀಗಿದೆ?" (open, extract duration) → `concern_noted` "ಸರಿ, ಮಗನಿಗೆ ತಿಳಿಸ್ತೀನಿ. ಬೇಕಾದ್ರೆ ಡಾಕ್ಟರ್ ಹತ್ರ ತೋರಿಸಿ." Else → `glad` "ಕೇಳಿ ಸಂತೋಷ ಆಯ್ತು!"
6. `message_child` — "ಮಗನಿಗೆ / ಮಗಳಿಗೆ ಏನಾದ್ರೂ ಹೇಳಬೇಕಾ?" (open; "ಇಲ್ಲ"/no → none; anything else saved verbatim as messageForChild).
7. `closing` — "ಸರಿ, ಚೆನ್ನಾಗಿರಿ. ನಾಳೆ ಮತ್ತೆ ಕರೆ ಮಾಡ್ತೀನಿ. ನಮಸ್ಕಾರ!" → done.

**Red flags — checked on EVERY parent utterance** (any step): chest pain, breathlessness, fall, fainting/unconscious, severe dizziness, heavy bleeding, stroke signs (face/arm weakness, slurred speech), severe sugar symptoms, "can't get up". → turn `redflag`: "ಇದು ಮುಖ್ಯ. ನಾನು ಈಗಲೇ ನಿಮ್ಮ ಮಗನಿಗೆ ತಿಳಿಸ್ತೀನಿ. ತುಂಬಾ ಜಾಸ್ತಿ ಇದ್ರೆ ತಕ್ಷಣ 108 ಗೆ ಕರೆ ಮಾಡಿ." → create URGENT alert immediately (before call ends) → then `closing` (skip remaining questions). Report status `urgent`.

**Medical question** from parent ("ಯಾವ ಮಾತ್ರೆ ತಗೋಬೇಕು?", "should I take…") → `medical_question` "ಅದನ್ನ ಡಾಕ್ಟರ್ ಹತ್ರ ಕೇಳಿ. ನಾನು ಮಗನಿಗೆ ಹೇಳ್ತೀನಿ." record as concern, then repeat the current question flow (continue to next step). Never give medical advice.

## Failure handling (engine + client)
- **Silence** (client sends `event:"silence"` after 8s no speech): 1st → `silence_1` "ನಾನು ಕೇಳ್ತಾ ಇದ್ದೀನಿ, ನಿಧಾನವಾಗಿ ಹೇಳಿ." + re-ask same question. 2nd on same step → `yesno_simplify` "ಹೌದು ಅಥವಾ ಇಲ್ಲ ಅಂತ ಹೇಳಿ ಸಾಕು." + re-ask (client also shows big ಹೌದು/ಇಲ್ಲ buttons). 3rd → `no_response_end` "ಸರಿ, ಆಮೇಲೆ ಮತ್ತೆ ಕರೆ ಮಾಡ್ತೀನಿ." end call, report `incomplete`, alert (warning) "Amma stopped responding during the call".
- **Low confidence** (confidence < 0.45 and not parseable) or **unparseable yes/no answer** → `repeat_louder` "ಕ್ಷಮಿಸಿ, ಸರಿಯಾಗಿ ಕೇಳಿಸ್ಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಜೋರಾಗಿ ಹೇಳ್ತೀರಾ?" + re-ask. Counts toward the same 3-strike limit as silence.
- **Not answered / declined**: client sends `event:"no_answer"` or `"declined"` on the initial turn → engine returns `retry_later` ("Will try again in 15 minutes") ; second no_answer for same parent same day → report `missed` + warning alert "Amma didn't pick up twice today".
- **Hang-up midway** (`event:"hangup"`): save partial report `incomplete` with whatever was learnt; alert only if a red flag or missed meds were already found.
- **Mixed language / dialects**: yes/no and symptom lexicons include Kannada script, romanized Kannada (Kanglish), English, a few Hindi words, and common dialect forms (e.g. North Karnataka "ಹೌದ್ರಿ", "ಇಲ್ಲರಿ", "ತಗೊಂಡೀನಿ", "ಎದಿ ನೋವು"). Normalise: lowercase, strip punctuation, Kannada + Latin matching, substring match on stems.
- **Numbers & durations**: "ಮೂರು ದಿನ", "3 days", "ಎರಡು ವಾರ", "ನಿನ್ನೆಯಿಂದ" (since yesterday) → duration text.
- **LLM failure** → silent fallback to rules. **TTS failure** → next priority. **STT unsupported** (Firefox/Safari, or Brave, which has the API but no speech service) → banner "Voice works in Google Chrome or Microsoft Edge" + big answer buttons + small text box (fallback only).

## Report (per call)
```
{ id, parentId, callId, date (ISO), status: "ok"|"concern"|"urgent"|"incomplete"|"missed",
  medicines: [{ name, slot, taken: true|false|null }],
  ate: true|false|null, mood: "good"|"okay"|"low"|null,
  concerns: [{ text, kind: "pain"|"sleep"|"mood"|"medical_question"|"other", since: string|null }],
  redFlags: [{ text, kind }],
  messageForChild: string|null,
  transcript: [{ speaker: "nenapu"|"parent", text, at }],
  summaryEn: "Took morning tablets ✅ · Ate ✅ · Said knee pain is worse since 3 days ⚠️",
  whatsappText: "Nenapu daily update for Amma (Sat 29 Nov) ...",
  usedLLM: boolean }
```
Status rules: urgent if any red flag; else concern if any medicine taken=false or concerns non-empty or mood low; incomplete/missed per failure rules; else ok.

## HTTP API (contract between server and frontend — do not change without updating both)
- `GET /api/health` → `{ ok:true, version, modes:{ understanding:"rules"|"anthropic"|"openai", tts:"sarvam"|"none", stt:"sarvam"|"browser", telephony:"not_set"|"twilio" } }`
- `GET /api/parents` → `Parent[]`; `POST /api/parents` → Parent; `PUT /api/parents/:id` → Parent; `DELETE /api/parents/:id`
  - Parent: `{ id, name, relation ("Amma"|"Appa"|"Ajji"|"Ajja"|other), childName, childRelation ("son"|"daughter"), town, phone, callTime ("08:30"), language ("kn"), medicines:[{id,name,slot}], createdAt }`
- `POST /api/calls` `{ parentId }` → `{ callId, turn }`
- `POST /api/calls/:callId/answer` `{ transcript?:string, confidence?:number|null, event?:"silence"|"hangup"|"no_answer"|"declined" }` → `{ turn, understood:object, alert:Alert|null, report:Report|null (when done) }`
  - Turn: `{ step, clipId, textKn, textEn, expect:"yesno"|"open"|"none", done:boolean }` (`expect:"none"` → client speaks it then immediately POSTs `{event:"continue"}`… simpler: engine never returns a standalone none-turn except the final one; instead it returns `prefix` turns). **Decided:** Turn may include `say: [{clipId,textKn,textEn}]` — an ordered list of lines to speak; the last line is the question if `expect` ≠ "none". `done:true` means hang up after speaking.
- `GET /api/calls/:callId` → call record (state + transcript)
- `GET /api/reports?parentId=&limit=` → Report[] newest first
- `GET /api/alerts?unacked=1` → Alert[]; `POST /api/alerts/:id/ack`
  - Alert: `{ id, parentId, reportId|null, callId, level:"urgent"|"warning", title, detail, createdAt, acked:false }`
- `GET /api/clips` → `[{ id, textKn, textEn, recorded:boolean, url|null }]`; `POST /api/clips/:id` (raw audio body, `Content-Type: audio/webm` or audio/*) → saves to `DATA_DIR/clips/<id>.webm`; `DELETE /api/clips/:id`. Served at `GET /clips/<id>.webm`.
- `POST /api/tts` `{ text, lang }` → audio (Sarvam) or `501 { error:"key_not_set", message:"SARVAM_API_KEY not set" }`
- `POST /api/stt` (audio body) → `{ transcript, confidence }` or 501 key_not_set
- `POST /api/telephony/call` `{ parentId }` → 501 `{ error:"key_not_set", message:"Telephony key not set (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER). Use the simulated call." }`
- `POST /api/demo/reset` → reseed demo data.

## Seed data
Parent: **Lakshmamma**, relation Amma, town Mandya, child **Ashish** (son), call 08:30, medicines: "BP tablet (Amlodipine)" morning, "Sugar tablet (Metformin)" morning, "Sugar tablet (Metformin)" night. 6 days of past reports: mostly ok, one day night tablet missed, two days "knee pain" concern, so the dashboard looks lived-in.

## Screens (`public/`)
- `index.html` — landing: what Nenapu is (2 lines, Kannada + English), three big buttons: "▶ Try a call (as Amma)", "Family dashboard", "Voice Studio"; mode badges from /api/health ("Understanding: built-in rules (offline)" etc.).
- `call.html?parent=<id>` — **looks like a phone**: incoming-call screen ("Nenapu ಕರೆ ಮಾಡ್ತಿದೆ…", green Answer / red Decline). In-call: timer, pulsing mic ring when listening, **large Kannada caption** of what Nenapu says + small English line, live interim transcript of what parent says, red Hang up. For yesno, large ಹೌದು / ಇಲ್ಲ fallback buttons appear after the 2nd failure (or always if STT unsupported). Side panel (desktop) "What Nenapu understood" live JSON-ish chips — great for the demo video. On done: show report card + link to dashboard.
- `family.html` — child's dashboard: parent picker, URGENT banner (red, with ack button) polling every 3s, today's card (meds ✅/❌/–, food, mood, concerns with duration, message from Amma in quotes), "Send to WhatsApp" button = `https://wa.me/?text=<encoded whatsappText>` (works without keys), 7-day history strip with status colors, expandable transcript per report, "Call Amma now (real phone)" button → calls /api/telephony/call and shows the key-not-set message.
- `setup.html` — add/edit parent + medicines (name + slot), call time. Simple form (this is for the child, typing is fine).
- `studio.html` — Voice Studio: list every prompt with Kannada text, ▶ play, ● record (MediaRecorder), save/delete. Explains: "Record these once in a warm Kannada voice (2 minutes). The call uses your recordings."
- Mobile-first, warm palette (deep green + marigold), Noto Sans Kannada via Google Fonts with system fallback. Accessible: big tap targets, high contrast.

## Repo layout
```
nenapu/
  docker-compose.yml  Dockerfile  .dockerignore  .env.example  package.json  README.md  SPEC.md
  src/server.js  src/db.js  src/seed.js  src/providers/{llm.js,sarvam.js,telephony.js}
  src/engine/{callEngine.js,nlu.js,lexicon.js,report.js}  src/locales/{kn.json,en.json}
  public/{index.html,call.html,family.html,setup.html,studio.html, css/app.css, js/{api.js,voice.js,call.js,family.js,setup.js,studio.js}}
  test/nlu.test.js  test/engine.test.js   (node --test)
  docs/ (deck + demo script)
```
