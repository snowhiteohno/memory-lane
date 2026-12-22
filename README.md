# Memory Lane

**A patient voice companion for people living with dementia.** Built solo for *Developers Assemble* (Voqalize × OSCode).

**Live:** https://snowhiteohno.github.io/memory-lane/ · **Family page:** https://snowhiteohno.github.io/memory-lane/care.html

## The problem

More than 50 million people live with dementia, and almost all of their care is given at home by family. The same questions come back all day: *Who is this? What day is it? Where is my husband?* Answering the fortieth "who is Ravi?" as kindly as the first is exhausting. And some answers hurt: telling someone that their husband died is new grief every time they hear it.

Screens don't help much here. Menus, search and small text are exactly what dementia takes away first. Talking is what's left.

## What Memory Lane does

**For the person living with dementia.** A tablet with one big button. They talk to Meera, a companion with a face and a voice. When they ask about someone, that person's photo and story fill the screen while Meera talks. She answers the tenth repeat as warmly as the first, never says "I already told you", and never tests their memory.

**For the family.** A family page where they build a *memory book*: people, places and moments, each with a photo, a short story and **guidance on how to talk about it**:

> *Suresh passed away in 2019. Do not tell her he died; it is new grief every time. Talk about him warmly, then gently move to Anjali's visit.*

Meera follows that guidance, and quietly leaves the family a log of what came up: questions asked again and again (*"Asked about Ravi, 4 times this visit"*), moments of confusion or distress, and happy ones.

### What it can do

| The person says | Meera |
|---|---|
| "Who is this?" / "Who's Ravi?" | Shows Ravi's photo and story, explains in two short sentences |
| "What day is it? Where am I?" | Shows today's card: the day, the date, where they are, who is coming |
| "Where is Suresh? Is he coming for dinner?" | Follows the family's guidance: talks about happy memories of him, then leads to today's visit. Logs it for the family |
| "Can we play a game?" | A gentle naming game: a photo with the name hidden, celebrating any close answer and revealing it kindly, never a test they fail |
| "Talk to me in Tamil" | Switches language mid-conversation |

## How it uses Voqalize

- **The screen moves with the voice.** Every photo, the family grid and the day card are Voqalize *actions* (`show_memory`, `show_family`, `show_today`) dispatched in the same turn as the words, so the photo appears as Meera says the name.
- **A face, not a chatbot.** The Voqalize avatar (Meera) speaks with lip-synced mouth movement and nods when she shows a memory. For someone who is confused, a face is far easier to trust than a text box.
- **Patience set to maximum.** Older speakers pause mid-sentence while they look for a word. The brain sets `stt.patience = 10` so Meera waits instead of cutting them off, which is the quickest way to make someone stop talking.
- **Seven Indian languages, with code-mixing.** English, Hindi, Tamil, Telugu, Kannada, Malayalam and Marathi, using the multilingual recognizer (`audira-multi`) paired with English. People with dementia often fall back to their first language, so the family picks it, and the person can switch mid-chat.
- **Invisible actions for the family.** `caregiver_note` and `repeat_note` are actions the patient never sees: they go to the family's log, not the screen.
- **Never silent.** If a turn would only move the screen and say nothing, the brain asks the model once more with tools off, so the person is never left waiting in silence.

## Architecture

```
 tablet (web/)                          Voqalize                       brain/ (Python)
 ┌────────────────────┐  WebRTC audio  ┌──────────────┐   Cortex      ┌──────────────────────┐
 │ Meera's face       │◄──────────────►│ speech, turns│◄────────────►│ Companion(GeminiBrain)│
 │ photo / day card   │  ui-commands   │ avatar, ack  │  user turns   │ memory book in prompt │
 │ family page (book, │◄───────────────│              │  + actions    │ tools → screen actions│
 │ guidance, the log) │                └──────────────┘               └──────────────────────┘
 └────────────────────┘
```

- `web/`: plain HTML, CSS and ES modules, no build step. The room's light follows the time of day (morning, afternoon, dusk, night), itself an orientation cue for someone who has lost track of time. The memory book lives on the device (`localStorage`); photos never leave it, and only the words are sent to the brain in the session's `init`.
- `brain/brain.py`: one `GeminiBrain` subclass. The memory book and each memory's guidance are folded into the system prompt at session start; tools put things on screen.
- `brain/test_brain.py`: drives the real brain in text over the real wire (Voqalize's conformance driver) and checks that a repeated question is logged and that Meera never tells Kamala her husband died.

## Run it locally

```bash
# brain
cd brain
uv venv -p 3.12 .venv && uv pip install -p .venv -r requirements.txt
cp .env.example .env      # GEMINI_API_KEY, VOQALIZE_AGENT_SECRET, VOQALIZE_CORTEX_URL
set -a; . ./.env; set +a
.venv/bin/python brain.py

# page (any static server on http://localhost:5173)
python3 -m http.server 5173 -d web
```

Put your agent id and a publishable `pk_` key (allowed origin `http://localhost:5173`) in `web/config.js`.

## Privacy

The sample family (Kamala, Ravi, Anjali, Suresh) is made up. Real photos added on the family page stay in that browser. Sessions are started with recording off.

## Credits

[Voqalize](https://voqalize.com) (voice, avatar, SDK), Google Gemini (the model), [Pipecat client](https://github.com/pipecat-ai/pipecat-client-web), Newsreader, Atkinson Hyperlegible and Caveat fonts (Google Fonts, SIL Open Font License). The day and night room paintings in `web/assets/` are AI-generated illustrations (OpenAI image generation); see `web/assets/ART-DIRECTION.md` for the prompts. Sample family photos from [Unsplash](https://unsplash.com) under the Unsplash License; the people in them are not the characters described. Atkinson Hyperlegible was designed by the Braille Institute for low-vision readers.
