# ನೆನಪು · Nenapu

**A daily Kannada voice check-in call for elderly parents who live alone.**

Millions of parents live alone in towns like Mandya, Hubballi and Davanagere while their children work in Bangalore and other cities. Nenapu calls the parent every day and talks to them in everyday Kannada: *did you take your tablets, have you eaten, how are you today?* The parent just talks, on any phone. The son or daughter gets a clear summary and an **urgent alert** if Amma mentions chest pain, a fall, breathlessness or dizziness, or if she doesn't pick up.

> Built for **India Runs on Voice** (Scaler × Wispr Flow), healthcare / everyday-access track.

## Run it (one command)

```bash
docker compose up --build
```

Then open **http://localhost:3001** in **Google Chrome**. Chrome has Kannada speech recognition built in.

> **Port:** `docker-compose.yml` maps **3001** on your computer to the app (`"3001:3000"`). To use another port, change only the left number.

> **Browser:** use **Google Chrome** (recommended) or Microsoft Edge for voice, and allow the microphone. **Brave, Firefox and Safari can't do Kannada speech recognition**: the app detects this and switches to big Yes/No buttons and typing, so you can still try every flow.

No API keys and no `.env` file are needed. Everything works offline with the built-in Kannada engine.

Without Docker: `npm install && npm start` (Node 20+), then open http://localhost:3000.

## Try it

**Fastest way:** open **Live demo** (`/demo.html`). Amma's phone is on the left and her son's live dashboard is on the right, in one tab. Answer the call, speak Kannada, and watch the report and alerts appear on the right.

1. **▶ Try a call (as Amma).** Press *Answer* and speak Kannada when the ring pulses. Allow the microphone. Try:
   - `ಹೌದು, ತಗೊಂಡೆ` (yes, took it) · `ಇಲ್ಲ, ಮರೆತು ಹೋಯ್ತು` (no, forgot)
   - `ಮಂಡಿ ನೋವು ಇದೆ` (knee pain) → `ಮೂರು ದಿನದಿಂದ` (for 3 days)
   - `ಎದಿ ನೋವು ಆಗಾಕ ಹತ್ತೈತಿ` (North Karnataka dialect for "chest pain is starting") → urgent alert
   - `ಯಾವ ಮಾತ್ರೆ ತಗೋಬೇಕು?` (which tablet should I take?) → Nenapu politely refers to the doctor and never gives medical advice
2. **Family dashboard.** This is the son's view: today's summary, a **7-day trend** (e.g. "All tablets taken 5 of 6 days · Knee pain mentioned on 2 days"), each day's transcript, urgent alerts (refreshed every 3 seconds) and **Send to WhatsApp**.
3. **Voice Studio.** The app ships with a **default Kannada voice pack** (`public/default-clips/`), so calls are audible straight away with no keys. You can re-record any prompt in your own voice; your recording always takes priority. Captions are always shown too.
4. **Add a parent.** Name, town, call time and medicines.

## How it works

```
Amma speaks ──► Speech-to-text (Chrome kn-IN · or Sarvam AI)
            ──► Nenapu engine: state machine + Kannada / Kanglish / dialect NLU
                 · yes/no with negation ("ತಗೊಂಡಿಲ್ಲ" = no)
                 · red flags on EVERY answer → instant urgent alert
                 · concerns + duration, mood, message for the child
                 · optional LLM enrichment (Claude / OpenAI), rules always the fallback
            ──► Reply: recorded clip · Sarvam TTS · browser voice · captions
            ──► Report → family dashboard + WhatsApp summary
```

**Things going wrong are part of the design.**
- **Silence:** "ನಾನು ಕೇಳ್ತಾ ಇದ್ದೀನಿ…" (I'm listening…), then a simpler yes/no question with big buttons, then a polite end and a warning to the family.
- **Noise or unclear answer:** "ಸ್ವಲ್ಪ ಜೋರಾಗಿ ಹೇಳ್ತೀರಾ?" (could you say that a little louder?) This counts toward the same 3-try limit.
- **No answer twice:** reported as a missed call, and the family is alerted.
- **Hang-up midway:** a partial report is saved.
- **Medical questions:** always referred to the doctor. Nenapu never diagnoses.
- **Any service down:** it falls back to the next option, and the call never breaks.

## No API keys, ever

Nenapu runs entirely on its own code: the Kannada understanding engine, Chrome's speech recognition and the bundled Kannada voice. **No key is used, even if your computer has one set.** `docker-compose.yml` passes no keys into the container, and the app ignores any key unless `NENAPU_ENABLE_KEYS=1` is set on purpose. The code for optional future integrations (LLM, Sarvam voice, Twilio calls) lives in `src/providers/`, and those features show "key not set" when off.

## Project layout

- `src/engine/`: call state machine, NLU, Kannada lexicon, report builder
- `src/providers/`: LLM, Sarvam and telephony, each optional with a fallback
- `src/locales/kn.json`: every Kannada prompt
- `public/`: live demo (split screen), call screen, family dashboard, setup and Voice Studio (vanilla JS, no build step); `public/default-clips/` holds the bundled Kannada voice
- `test/`: `npm test` (Node's built-in test runner)
- `docs/`: pitch deck, demo script and pitch notes
