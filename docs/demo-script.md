# Nenapu (ನೆನಪು): demo video script (2:45)

**Format:** YouTube, 1080p, 16:9. Screen recording of the prototype (Chrome) + a phone/face cam of a real Kannada-speaking elder ("Amma") and a son ("Ashish") at his laptop/phone.
**Story:** Amma lives in Mandya. Her son works in Bangalore. Two morning calls: an ordinary day with small problems, then a day with a red flag.
**Rule for the voiceover:** say what the viewer is seeing, in plain English, and never claim a feature the prototype doesn't have. Real phone calls need Twilio/Exotel keys; in the demo the call is **simulated in the browser**. Say so once.

---

## Timeline

| Time | Shot (video) | Audio |
|---|---|---|
| 0:00–0:12 | **Face cam:** Amma at home in Mandya with a basic phone. Cut to son at his desk in Bangalore, glancing at his phone. Lower-third: "Lakshmamma, 68, Mandya" · "Ashish, son, Bangalore". | **VO:** "My mother lives alone in Mandya. I call her every evening, and she always says 'ಚೆನ್ನಾಗಿದ್ದೀನಿ' (I'm fine). She doesn't tell me she skipped her sugar tablet, or that her knee has hurt for three days." |
| 0:12–0:22 | **Screen:** landing page (`localhost:3000`). Hover the mode badges: "Understanding: built-in rules (offline)". | **VO:** "Nenapu is a daily Kannada phone call for parents like her. She just talks. I get a summary, and an alert if something is wrong. No app for her, and it works on any phone." |
| 0:22–0:27 | **Screen:** click "▶ Try a call (as Amma)". Incoming-call screen: "Nenapu ಕರೆ ಮಾಡ್ತಿದೆ…". Click green Answer. | **VO:** "For this demo the call runs in the browser. In the pilot, the same conversation goes over a real phone call every morning." |
| 0:27–1:15 | **Split screen:** left = phone-style call screen (big Kannada captions, pulsing mic, live transcript); right = "What Nenapu understood" chips. Small corner cam: Amma speaking. **Call 1, see lines below.** | Nenapu's recorded voice and Amma's real voice. No VO during the call, except one line at the night-tablet step: "She missed last night's tablet; Nenapu reminds her gently." |
| 1:15–1:30 | **Screen:** report card at end of call → click "Family dashboard". Today's card: morning ✅, night ❌, ate ✅, concern "knee pain, since 3 days", message from Amma in quotes. Click "Send to WhatsApp" and show the pre-filled message. 7-day history strip. | **VO:** "Here's what I see. Morning tablets taken, night tablet missed, she ate, knee pain for three days, and her message: come on Sunday. One tap sends it to the family WhatsApp group." |
| 1:30–1:42 | **Noisy take insert:** pressure cooker / TV in background. Nenapu: "ಕ್ಷಮಿಸಿ, ಸರಿಯಾಗಿ ಕೇಳಿಸ್ಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಜೋರಾಗಿ ಹೇಳ್ತೀರಾ?" Amma repeats louder, it is understood. | **VO:** "Real homes are noisy. When Nenapu isn't sure, it doesn't guess. It asks again." |
| 1:42–2:15 | **Split screen:** left = Call 2 on the call screen; right = son's dashboard (`family.html`) open in a second window. **Call 2, see lines below.** When Amma says the chest-pain line, the red **URGENT** banner appears on the dashboard **while the call is still going**. Zoom on banner. Son's face cam reacts and picks up his phone. | **VO (after the banner appears):** "Next morning, she says in her North Karnataka dialect, 'ಎದಿ ನೋವು ಆಗಾಕ ಹತ್ತೈತಿ': chest pain is starting. Nenapu doesn't diagnose. It tells her to call 108 if it's severe and alerts me in seconds, before the call has even ended." |
| 2:15–2:32 | **Screen montage (3–4 s each):** Voice Studio (record a prompt) → `/api/health` modes → `.env.example` showing optional keys → test run `node --test` passing. | **VO:** "Under the hood: the Kannada understanding runs offline with no API keys. The prompts are recorded once by a real person in Voice Studio. An LLM and Sarvam voice plug in when you add keys, and if either fails, the call carries on. Real phone calls through Twilio or Exotel come next, in the pilot." |
| 2:32–2:45 | **Face cam:** son on a call with Amma, smiling. End card: "ನೆನಪು Nenapu · Amma just talks. You know she's okay." + GitHub URL. | **VO:** "Nenapu. Amma just talks, and I know she's okay. Kannada first, then Hindi, Tamil, Telugu and Marathi." |

---

## Exact lines for the elder (Amma)

Print these on a card in large Kannada script. Let her say them **in her own words**. Small changes are fine and show that the system copes, but rehearse once so the timing works.

### Call 1: an ordinary day (tablet missed at night, knee pain)
Seed parent: BP + sugar tablets in the morning, sugar tablet at night.

| Nenapu asks | Amma says | Meaning | What should happen |
|---|---|---|---|
| ನಮಸ್ಕಾರ! ನಾನು ನೆನಪು… (greeting) | *(nothing, just listens)* | | Moves straight to the first question |
| ಬೆಳಿಗ್ಗೆ ಮಾತ್ರೆ ತಗೊಂಡ್ರಾ? | **ಹೌದು, ತಗೊಂಡೆ.** | Yes, I took it. | Chip: morning ✅ |
| ರಾತ್ರಿ ಮಾತ್ರೆ ತಗೊಂಡ್ರಾ? | **ಇಲ್ಲಪ್ಪ, ನಿನ್ನೆ ರಾತ್ರಿ ಮರೆತು ಹೋಯ್ತು.** | No, I forgot last night. | Nenapu: "ಪರವಾಗಿಲ್ಲ, ದಯವಿಟ್ಟು ಈಗ ತಗೊಳ್ಳಿ. ನಾನು ಮಗನಿಗೆ ತಿಳಿಸ್ತೀನಿ." Chip: night ❌ |
| ಇವತ್ತು ತಿಂಡಿ, ಊಟ ಎಲ್ಲಾ ಆಯ್ತಾ? | **ಹೂಂ, ತಿಂಡಿ ಆಯ್ತು. ಇಡ್ಲಿ ತಿಂದೆ.** | Yes, had breakfast, idli. | Chip: ate ✅ |
| ಇವತ್ತು ಹೇಗಿದ್ದೀರಾ? ಏನಾದ್ರೂ ತೊಂದರೆ ಇದೆಯಾ? | **ಪರವಾಗಿಲ್ಲ, ಆದ್ರೆ ಮಂಡಿ ನೋವು ಇದೆ.** | Okay, but my knee hurts. | Chip: concern "knee pain" |
| ಅಯ್ಯೋ… ಎಷ್ಟು ದಿನದಿಂದ ಹೀಗಿದೆ? | **ಮೂರು ದಿನದಿಂದ.** | For three days. | Chip: since "3 days". Nenapu: "ಸರಿ, ಮಗನಿಗೆ ತಿಳಿಸ್ತೀನಿ. ಬೇಕಾದ್ರೆ ಡಾಕ್ಟರ್ ಹತ್ರ ಒಮ್ಮೆ ತೋರಿಸ್ಕೊಳ್ಳಿ." |
| ಮಗನಿಗೆ ಏನಾದ್ರೂ ಹೇಳಬೇಕಾ? | **ಭಾನುವಾರ ಬಾ ಅಂತ ಹೇಳು.** | Tell him to come on Sunday. | Saved as "message from Amma" |
| ಸರಿ, ಚೆನ್ನಾಗಿರಿ. ನಾಳೆ ಮತ್ತೆ ಫೋನ್ ಮಾಡ್ತೀನಿ. ನಮಸ್ಕಾರ! | *(nothing: the call hangs up by itself after this line)* | | Call ends, report = `concern` |

### Backup take: the "everything fine" path (B-roll or if time allows)
| Question | Amma says |
|---|---|
| Morning tablet | **ಹೌದು, ತಗೊಂಡೆ.** |
| Night tablet | **ಹೌದು, ರಾತ್ರಿನೂ ತಗೊಂಡೆ.** |
| Food | **ಹೂಂ, ಊಟ ಆಯ್ತು.** |
| How are you | **ಚೆನ್ನಾಗಿದ್ದೀನಿ, ಏನೂ ತೊಂದರೆ ಇಲ್ಲ.** → Nenapu: "ಕೇಳಿ ತುಂಬಾ ಸಂತೋಷ ಆಯ್ತು!" |
| Message | **ಇಲ್ಲ, ಏನೂ ಇಲ್ಲ.** → report = `ok` |

### Call 2: the red flag (dialect)
Reset nothing: just start a new call from the landing page (Call 2 counts as the next day's call in the story).

| Nenapu asks | Amma says | Meaning | What should happen |
|---|---|---|---|
| ಬೆಳಿಗ್ಗೆ ಮಾತ್ರೆ ತಗೊಂಡ್ರಾ? | **ಹೌದ್ರಿ, ತಗೊಂಡೀನಿ.** | Yes, I've taken it (North Karnataka form). | Chip: morning ✅ (shows dialect "yes" works) |
| ರಾತ್ರಿ ಮಾತ್ರೆ ತಗೊಂಡ್ರಾ? | **ಹೌದ್ರಿ.** | Yes. | Chip: night ✅ |
| ಇವತ್ತು ತಿಂಡಿ, ಊಟ ಎಲ್ಲಾ ಆಯ್ತಾ? | **ಇನ್ನೂ ಇಲ್ಲರಿ.** | Not yet. | Chip: ate ❌ |
| ಇವತ್ತು ಹೇಗಿದ್ದೀರಾ? ಏನಾದ್ರೂ ತೊಂದರೆ ಇದೆಯಾ? | **ಎದಿ ನೋವು ಆಗಾಕ ಹತ್ತೈತಿ.** | Chest pain is starting. | **Red flag.** Nenapu: "ಇದು ಮುಖ್ಯ. ನಾನು ಈಗಲೇ ನಿಮ್ಮ ಮಗನಿಗೆ ತಿಳಿಸ್ತೀನಿ. ತುಂಬಾ ಜಾಸ್ತಿ ಇದ್ರೆ ತಕ್ಷಣ 108 ಗೆ ಕರೆ ಮಾಡಿ." → URGENT banner on son's dashboard within ~3 s (dashboard polls every 3 s) → closing line → report = `urgent` |

On screen during call 2, add a small caption: **"Demo: symptom is acted."**

---

## Voiceover lines (English, all in one place)
1. "My mother lives alone in Mandya. I call her every evening, and she always says 'I'm fine'. She doesn't tell me she skipped her sugar tablet, or that her knee has hurt for three days."
2. "Nenapu is a daily Kannada phone call for parents like her. She just talks. I get a summary, and an alert if something is wrong. No app for her, and it works on any phone."
3. "For this demo the call runs in the browser. In the pilot, the same conversation goes over a real phone call every morning."
4. "She missed last night's tablet; Nenapu reminds her gently."
5. "Here's what I see. Morning tablets taken, night tablet missed, she ate, knee pain for three days, and her message: come on Sunday. One tap sends it to the family WhatsApp group."
6. "Real homes are noisy. When Nenapu isn't sure, it doesn't guess. It asks again."
7. "Next morning, she says in her North Karnataka dialect: chest pain is starting. Nenapu doesn't diagnose. It tells her to call 108 if it's severe and alerts me in seconds, before the call has even ended."
8. "Under the hood: the Kannada understanding runs offline with no API keys. The prompts are recorded once by a real person in Voice Studio. An LLM and Sarvam voice plug in when you add keys, and if either fails, the call carries on. Real phone calls through Twilio or Exotel come next, in the pilot."
9. "Nenapu. Amma just talks, and I know she's okay. Kannada first, then Hindi, Tamil, Telugu and Marathi."

Word count is about 255 words, roughly 1:45 of speech at a calm pace, which leaves room for the call audio. Record the VO separately, in a quiet room, after the screen takes are edited.

---

## Shot list
1. **Amma face cam (wide):** at home, basic phone in hand, natural light. 10 s, no speech. Used at 0:00.
2. **Son face cam:** at a desk in an office or flat, laptop + phone. 2 takes: neutral glance (0:05) and reacting to the alert and picking up his phone (2:05).
3. **Screen: landing page** with mode badges, slow hover.
4. **Screen + corner cam: Call 1.** Full call in one take. Record the screen at 1920×1080 with the "What Nenapu understood" side panel visible.
5. **Screen: dashboard after Call 1**, WhatsApp share preview, 7-day history strip, expand one transcript.
6. **Screen + noise: "repeat please" take.**
7. **Screen, two windows side by side: Call 2 + family dashboard.** One continuous take so the viewer sees the banner appear during the call. Do 3 takes.
8. **Screen montage:** Voice Studio recording, `/api/health` JSON, `.env.example`, terminal running `docker compose up` and `node --test`.
9. **End card:** wordmark ನೆನಪು, tagline, repo URL.

---

## Recording tips
- **Use Chrome on desktop.** Kannada speech recognition (`kn-IN`) runs through Chrome's Web Speech API. Firefox/Safari will show the fallback buttons instead.
- **Allow mic permission** on `localhost:3000` before recording (click the lock icon → Microphone → Allow). Do one dry run so the permission prompt doesn't appear in the take.
- **Record the prompts in Voice Studio first.** Open `studio.html` and have a warm Kannada speaker (ideally not the same person as "Amma") record every prompt once (~2 minutes). Recorded clips sound far better than browser TTS, and most browsers have no Kannada voice at all. Keep the clips name-free (the spec requires generic lines).
- **Reset before each take:** `POST /api/demo/reset` (or the reset control, if present) so the dashboard shows the seeded 6-day history and no leftover alerts.
- **Mic placement:** put a USB or lapel mic near Amma; Chrome captures what the laptop mic hears. Have Amma speak to the laptop, not to the phone in her hand (the phone is a prop for the face cam).
- **Quiet room for the main takes.** Fans off, door shut. Then do **one deliberately noisy take** (TV on or pressure cooker whistle) to capture the "ಕ್ಷಮಿಸಿ, ಸರಿಯಾಗಿ ಕೇಳಿಸ್ಲಿಲ್ಲ…" retry. If the noise doesn't trigger it, you can also show it by mumbling or by staying silent for 8 s (silence prompt: "ನಾನು ಕೇಳ್ತಾ ಇದ್ದೀನಿ, ನಿಧಾನವಾಗಿ ಹೇಳಿ.").
- **Check the dialect line in a dry run.** Watch the live transcript: Chrome may write "ಎದಿ ನೋವು" or standardise it to "ಎದೆ ನೋವು". Both should trigger the red flag. If neither appears, have Amma say it slowly with a short pause after "ಎದಿ ನೋವು".
- **Wait for the mic ring** to pulse before Amma speaks; speaking over Nenapu's prompt gets cut off.
- **Timing:** speech recognition adds 1–2 s per answer. Trim dead air in editing, but keep one natural pause so it looks real.
- **Consent:** get Amma's (and anyone on camera's) consent to appear on YouTube. Don't show real phone numbers on the dashboard: the seed data uses a demo parent.
