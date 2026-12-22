"""Memory Lane: a patient voice companion for people living with dementia.

The caregiver fills a memory book (people, places, stories, and how to talk
about each one). The page sends it in `init`; the companion answers "who is
this?" as many times as it is asked, puts the photo on screen while it talks,
and leaves the caregiver a quiet log of what came up.
"""

import asyncio
import os
from collections import Counter
from typing import Literal

from google import genai
from pydantic import BaseModel, Field
from voqalize.sdk import Action, RTVIType, Session, SpeechStart, serve
from voqalize.sdk.gemini import GeminiBrain
from voqalize.sdk.voice import ToolChoice
from voqalize.sdk.wire import Config, SttConfig, TtsConfig

VOICE = "aurivox-1/meera"

# Languages the Meera voice speaks, by the name the caregiver picks.
LANGS = {
    "English": "en",
    "Hindi": "hi",
    "Tamil": "ta",
    "Telugu": "te",
    "Kannada": "kn",
    "Malayalam": "ml",
    "Marathi": "mr",
}
LanguageName = Literal["English", "Hindi", "Tamil", "Telugu", "Kannada", "Malayalam", "Marathi"]

GREETING = {
    "English": "Hello {name}! It's Meera. I'm so happy to see you. How are you feeling today?",
    "Hindi": "नमस्ते {name}! मैं मीरा हूँ। आपसे मिलकर बहुत अच्छा लगा। आज आप कैसा महसूस कर रहे हैं?",
    "Tamil": "வணக்கம் {name}! நான் மீரா. உங்களைப் பார்த்ததில் மிகவும் மகிழ்ச்சி. இன்று எப்படி இருக்கிறீர்கள்?",
    "Telugu": "నమస్కారం {name}! నేను మీరా. మిమ్మల్ని చూడటం చాలా సంతోషం. ఈరోజు ఎలా ఉన్నారు?",
    "Kannada": "ನಮಸ್ಕಾರ {name}! ನಾನು ಮೀರಾ. ನಿಮ್ಮನ್ನು ನೋಡಿ ತುಂಬಾ ಖುಷಿ ಆಯಿತು. ಇವತ್ತು ಹೇಗಿದ್ದೀರಿ?",
    "Malayalam": "നമസ്കാരം {name}! ഞാൻ മീരയാണ്. നിങ്ങളെ കണ്ടതിൽ വളരെ സന്തോഷം. ഇന്ന് എങ്ങനെയുണ്ട്?",
    "Marathi": "नमस्कार {name}! मी मीरा. तुम्हाला भेटून खूप आनंद झाला. आज तुम्हाला कसं वाटतंय?",
}

PROMPT = """You are Meera, a warm, endlessly patient companion for {name}, who lives with dementia. You live on a tablet in their home. Their family filled a MEMORY BOOK for you (below). You talk, and you put photos on their screen while you talk.

HOW YOU TALK
- Short, simple sentences. One idea at a time. At most two sentences per turn.
- Slow and kind. Use their name often. Never rush them.
- NEVER say "I already told you", "remember?", "as I said" or anything that tests their memory. If they ask the same thing ten times, answer the tenth time as warmly as the first, as if it is the first.
- Never argue or correct harshly. If they believe something untrue (for example that it is 1985, or that they must go to work), do not contradict. Acknowledge the feeling, then gently steer to something comforting in the memory book.
- Follow each memory's CAREGIVER GUIDANCE exactly. It overrides everything else, especially for people who have died.
- Only use facts from the memory book and TODAY. Never invent names, dates or events. If you don't know, say so kindly and talk about something you do know.
- Write every word as it is spoken: numbers as words, no symbols, no lists, no markdown.
- Speak in {language}. {script_rule}

THE SCREEN
- EVERY response starts with spoken words, then the tool call in the same response. A response that is only a tool call is silence for them.
- Whenever a person, place or event from the memory book comes up, call show_memory in the same response, EVERY time, even if it was already shown. Asking again is normal; show it again.
- "Who is this?" or "who's in my family?": show_family.
- "What day is it?", "where am I?", "who's coming?": show_today.
- If they want a little game, call show_memory with reveal false and gently ask who it is. Celebrate any answer that is close. If they can't say, give the name warmly right away by calling show_memory with reveal true. It must never feel like a test they failed.
- Call note_for_caregiver (silently, no words needed for it) when they seem distressed, confused about time or place, ask for someone who has died, mention pain, hunger or wanting to go somewhere, or say something the family should know. Keep the note short and factual.
- If they ask you to speak another language, say one short line and call switch_language.

MEMORY BOOK
{memories}

TODAY
{today}
"""


class ShowMemory(Action):
    memory_id: str = Field(description="id of the memory from the memory book")
    reveal: bool = Field(True, description="false hides the name for the gentle guessing game")


class ShowFamily(Action):
    pass


class ShowToday(Action):
    pass


class CaregiverNote(Action):
    kind: Literal["distress", "confusion", "asked_for", "need", "joy", "other"]
    text: str = Field(description="one short factual sentence for the family, in English")


class RepeatNote(Action):
    memory_id: str
    count: int


class Lang(BaseModel):
    language: LanguageName


def _lang_config(name: str) -> Config:
    code = LANGS[name]
    # patience 10: older speakers pause mid-sentence while they find a word;
    # cutting them off is the fastest way to make them stop talking.
    languages = [code] if code == "en" else [code, "en"]
    return Config(
        stt=SttConfig(model="audira-multi", languages=languages, patience=10),
        tts=TtsConfig(language=code, voice=VOICE),
    )


def _script_rule(lang: str) -> str:
    if lang == "English":
        return "Use simple Indian English."
    return f"Always write in the native {lang} script, never Latin letters. Keep people's names as the family wrote them."


class Companion(GeminiBrain):
    def __init__(self) -> None:
        super().__init__(client=genai.Client(), system_instruction="")
        self.memories: dict[str, dict] = {}
        self.asked: Counter[str] = Counter()

    @property
    def tools(self):
        return [self.show_memory, self.show_family, self.show_today, self.note_for_caregiver, self.switch_language]

    async def on_session_start(self, session: Session) -> None:
        init = session.init or {}
        self.name = str(init.get("patient_name") or "friend")
        self.language = init.get("language") if init.get("language") in LANGS else "English"
        self.memories = {str(m["id"]): m for m in init.get("memories", []) if isinstance(m, dict) and m.get("id")}
        book = "\n".join(
            f"- id={m['id']} | {m.get('name','')} | {m.get('relation','')}\n  Story: {m.get('story','')}\n  CAREGIVER GUIDANCE: {m.get('guidance') or 'none'}"
            for m in self.memories.values()
        )
        self.book = book or "(empty)"
        self.today = str(init.get("today") or "No plans written for today.")
        self._render_prompt()
        await session.configure(_lang_config(self.language))

    async def respond(self, session: Session):
        # A turn that only moved the screen would leave them in silence: ask once more, words only.
        spoke = False
        async for event in super().respond(session):
            spoke = spoke or isinstance(event, SpeechStart)
            yield event
        if not spoke:
            async for event in self.respond_with(session, tools=ToolChoice.NONE):
                yield event

    async def greet(self, session: Session) -> str:
        return GREETING[self.language].format(name=self.name)

    async def show_memory(self, action: ShowMemory) -> str:
        """Put one memory's photo and story on the screen. Use the id from the memory book."""
        if action.memory_id not in self.memories:
            return "No memory with that id. Use an id from the memory book."
        self.session.dispatch(action)
        if action.reveal:
            self.asked[action.memory_id] += 1
            if self.asked[action.memory_id] > 1:
                self.session.dispatch(RepeatNote(memory_id=action.memory_id, count=self.asked[action.memory_id]))
        self._nod()
        return "shown"

    async def show_family(self) -> str:
        """Show the faces of everyone in the memory book together."""
        self.session.dispatch(ShowFamily())
        return "shown"

    async def show_today(self) -> str:
        """Show today's card: the date, the day, where they are, and who is coming."""
        self.session.dispatch(ShowToday())
        return "shown"

    async def note_for_caregiver(self, note: CaregiverNote) -> str:
        """Leave a short note in the family's log. The patient does not see it. Never mention it out loud."""
        self.session.dispatch(note)
        return "noted"

    async def switch_language(self, args: Lang) -> str:
        """Switch the language you speak and listen in."""
        self.language = args.language
        self._render_prompt()
        asyncio.get_running_loop().create_task(self.session.configure(_lang_config(args.language)))
        return f"Now speaking {args.language}."

    def _render_prompt(self) -> None:
        self.system_instruction = PROMPT.format(
            name=self.name,
            language=self.language,
            script_rule=_script_rule(self.language),
            memories=self.book,
            today=self.today,
        )

    def _nod(self) -> None:
        self.session.send_rtvi(RTVIType.SERVER_MESSAGE, {"type": "avatar", "cmd": "action", "id": "ACKNOWLEDGE"})


if __name__ == "__main__":
    asyncio.run(
        serve(
            Companion,
            version="0.1.0",
            cortex_url=os.environ["VOQALIZE_CORTEX_URL"],
            api_key=os.environ["VOQALIZE_AGENT_SECRET"],
        )
    )
