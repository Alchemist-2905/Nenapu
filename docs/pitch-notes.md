# Nenapu (ನೆನಪು): pitch notes

## 60-second spoken pitch (about 160 words)

> My mother lives alone in a town. I live in Bangalore. Every evening I call and ask "ಊಟ ಆಯ್ತಾ?", and she says "ಹೂಂ, ಚೆನ್ನಾಗಿದ್ದೀನಿ." She doesn't tell me she skipped her sugar tablet, or that her knee has hurt for three days. Millions of families live like this. India already has about 149 million people over sixty, and roughly a quarter of them live alone or with only their spouse.
>
> Nenapu is a daily Kannada phone call for them. At 8:30 every morning it calls Amma on any phone, even a feature phone, and asks four or five simple questions. She just talks, in her own dialect. I get a WhatsApp summary: tablets, food, mood, concerns, a message from her. If she says "ಎದಿ ನೋವು" (chest pain), I get an urgent alert in seconds. It never diagnoses; it tells the family.
>
> The core runs offline, with no API keys. We want to start with twenty families in Karnataka.

Figures: 149 M (60+, 2022) from the UNFPA India Ageing Report 2023; "roughly a quarter" = 5.7% alone + 20.3% with spouse only, LASI Wave 1.

---

## The 8 toughest questions

### 1. Will elderly parents accept a call from an AI?
We don't know yet, and the pilot is designed to find out. We measure the answer rate and how many calls finish. What we've done to make it likely:
- **It's a normal phone call**, the one technology every parent already uses. Nothing to install or learn.
- **A warm human voice.** Prompts are recorded once by a real Kannada speaker in Voice Studio, not robotic TTS.
- **The child introduces it.** On setup, the son or daughter tells Amma: "Nenapu will call you every morning for me." The greeting says it's calling on her son's behalf.
- **Short and predictable:** same time every day, the same 4–5 questions, about 2 minutes.
- **It understands how she really talks:** dialect, "BP tablet", "sugar", short answers like "ಹೂಂ".
- **It fails gracefully:** if she's silent or unclear it asks gently, offers "just say yes or no", and never scolds.
If parents refuse in the pilot, we'll learn why. One option is having the child's own recorded voice ask the questions.

### 2. What about liability? What if you miss a heart attack?
- **Nenapu is not a medical device and not an emergency service.** It never diagnoses and never gives medical advice. Medical questions get "ಅದನ್ನ ಡಾಕ್ಟರ್ ಹತ್ರ ಕೇಳಿ" (ask the doctor) and are passed to the child.
- **Red flags are deliberately over-sensitive.** Chest pain, fall, breathlessness, fainting, severe dizziness, stroke signs and "can't get up" are checked on every sentence, at any step. We would rather send a false alarm than miss one.
- **The parent is always told to call 108** if it's severe, and the family is alerted immediately, before the call ends.
- **Red-flag detection uses our rule engine, not the LLM**, so it is predictable, testable and works offline.
- Terms say clearly what Nenapu is and isn't. We want a geriatric doctor as advisor to review the red-flag list and wording (it's part of our ask).
- The comparison isn't a perfect system. It's today's reality, where nobody asks her at all on most days.

### 3. What does a call cost?
**Our estimate,** per 1-minute call:
- Phone minute: ~₹0.80–1.15. Exotel doesn't publish per-minute rates; this is a third-party reported figure (CloudTalk, citing DialNexa), so it's unverified.
- Kannada speech-to-text: ₹0.49/min (Sarvam AI pay-as-you-go, excl. GST).
- Nenapu's voice: ₹0, because the prompts are pre-recorded.
- Optional LLM extraction: under ₹0.10 (our rough estimate).

That's **~₹1.3–1.7 per 1-minute call, ~₹40–55 a month.** A 2-minute call is ~₹80–105 a month. Against a hypothesised ₹99–199/month subscription, that leaves a margin, and it can be cut further: self-hosted open-source AI4Bharat Kannada speech models, bulk telephony rates, and the free offline rule engine instead of an LLM. Pricing is a hypothesis we'll test in the pilot (₹99 / ₹149 / ₹199).

### 4. Why not just call your mother?
You should, and Nenapu makes that call better. It doesn't replace it.
- Parents **don't tell their children** about small problems, so they won't worry. They're more likely to give a straight answer to a simple, neutral "did you take the tablet?" every day.
- Children are busy, and calls get skipped. Nenapu calls **every day at the same time**, and if she doesn't pick up twice, you know.
- You get a **record over time**: how many nights she missed the sugar tablet this month, and since when her knee has hurt. That's useful at the doctor.
- Your evening call can then be about her life, not a checklist: "Amma, I heard your knee hurts. Shall I book the doctor?"

### 5. Privacy: you're recording an elderly person's health information.
- **Consent first:** the parent is told on the first call who is calling and why, and can say no. The child sets up only their own parent.
- **Minimal data:** we store the answers and the transcript of a short call, not continuous audio. The prototype keeps data in a local JSON file on the server you run; no third party gets it unless you add an API key.
- **Only the family sees it:** the summary goes to the child, and nothing is shared with doctors or partners unless the family explicitly turns on "doctor share".
- **Optional AI providers can be switched off**, and the offline rule engine handles the call alone. Self-hosted open models are on the roadmap, so data can stay in India.
- For production we will design for India's Digital Personal Data Protection Act, 2023: purpose limitation, deletion on request and a named grievance contact.

### 6. Who are your competitors?
Elder care in India today is mostly human-led services, apps for seniors, or premium care:
- **Emoha Elder Care:** packages from ₹107/month up to ₹9,999; remote caregivers who check in, fall sensors, community (ThePrint, Mar 2025).
- **Samarth Care:** an app for families plus a 24x7 emergency response team (YourStory, Dec 2024).
- **Khyaal:** an app for seniors (digital literacy, entertainment, assistance), 2M+ registered (YourStory, Dec 2024).
- **KITES Senior Care (Bengaluru):** post-hospital, dementia and palliative care, packages from ₹60,000/month (ThePrint, Mar 2025).

**How Nenapu is different:** an automated call every day at near-zero marginal cost; no app or smartphone for the parent; Kannada-first and dialect-aware; a structured daily signal for the child. We see the human services as **partners**: when Nenapu raises an urgent alert, a care partner could be the one to respond.

### 7. Why Kannada first?
- **We speak it.** We can judge the tone, the dialects and what an elder actually says, and that is where voice products usually fail.
- **A real market:** 4.37 crore Kannada speakers (Census 2011), and Karnataka has an estimated ~55 lakh people aged 60+.
- **The founder's city is the distribution:** Bangalore is full of people whose parents live in Mandya, Mysuru, Tumakuru, Hassan, Hubballi and Belagavi.
- **Indian-language voice is under-served** compared with Hindi and English. Dialects such as North Karnataka "ಎದಿ ನೋವು ಆಗಾಕ ಹತ್ತೈತಿ" are where we prove the approach.
- **The design carries over:** each new language adds prompts, a lexicon and dialect forms, not a new product. Hindi, Tamil, Telugu and Marathi are next.

### 8. How will you reach users?
- **Pilot (months 0–2):** 20 Bangalore families with parents in Karnataka towns, from our own network. Free, real phone calls, with feedback from the children.
- **Paying families (months 3–6, target 500):** Bangalore apartment and tech-park WhatsApp groups and Kannada community groups. The WhatsApp summary itself spreads it: siblings in the family group see it, and it carries an invite.
- **Channels (months 6–12):** employers offering it as a benefit for staff with parents back home; town pharmacies and clinics signing people up at the counter; Kannadigas abroad whose parents live in Karnataka.
- **Pilot success bar (our targets):** 80% of calls answered, 70% of children reading the summary daily, 4-week retention above 60%, and at least 1 in 3 families ready to pay.

---

## Sources
- UNFPA & IIPS, *India Ageing Report 2023*: 149 M aged 60+ in 2022 (10.5%), 347 M (20.8%) by 2050. https://india.unfpa.org/sites/default/files/pub-pdf/iar_2023_rgb_web.pdf
- LASI Wave 1 (2017–18), weighted: 5.68% of 60+ live alone, 20.33% with spouse only. Nagargoje, James & Muhammad, *Scientific Reports* 2022. https://pmc.ncbi.nlm.nih.gov/articles/PMC9708669
- Kannada speakers 4.37 crore (Census 2011). The News Minute. https://www.thenewsminute.com/article/what-india-speaks-south-indian-languages-are-growing-not-fast-hindi-83823
- Karnataka 60+ ≈ 54.87 lakh (state Health Dept estimate from 2011 Census projection). Deccan Herald. https://www.deccanherald.com/india/karnataka/only-4-of-elderly-population-in-karnataka-vaccinated-so-far-961022.html
- Sarvam AI pricing (STT ₹0.49/min pay-as-you-go). https://docs.sarvam.ai/api/getting-started/pricing
- Exotel per-minute (third-party reported, unverified). https://www.cloudtalk.io/blog/exotel-pricing/
- Emoha, KITES: ThePrint, 5 Mar 2025. https://theprint.in/ground-reports/indias-silver-economy-is-booming-app-startups-part-time-daughters-dementia-centres/2533818
- Samarth Care, Khyaal: YourStory, Dec 2024. https://yourstory.com/2024/12/reimagining-elder-care-startups-innovating-greying-population-senior

## Roadmap headline for the finale: regime-based call schedule
If asked "what's next?": the son enters meal times and, for each tablet, which meal it goes with and whether it's taken before, with or after food (e.g. A + B at breakfast, A + B + C after lunch, D after dinner). Nenapu then calls at exactly those times and asks only that meal's questions ("ಊಟ ಆಯ್ತಾ?" plus that meal's tablets), reusing the recorded morning, afternoon and night prompts. The "how are you today?" check-in stays once a day, and the dashboard tracks each tablet at each time. This is what we'll build at the finale.
