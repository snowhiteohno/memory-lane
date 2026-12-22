"""Drive Meera in text over the real wire with the real model. Run: .venv/bin/python test_brain.py"""

import asyncio

from voqalize.conformance import DirectConnection, VoqalizeDriver, brain_server, generate_keypair, mint_voqalize_token

from brain import Companion

INIT = {
    "patient_name": "Kamala",
    "language": "English",
    "today": "You are at home in Chennai. Anjali visits at five in the evening.",
    "memories": [
        {"id": "ravi", "name": "Ravi", "relation": "Your son", "story": "Engineer in Bengaluru, calls every Sunday.", "guidance": ""},
        {"id": "anjali", "name": "Anjali", "relation": "Your granddaughter", "story": "Studies medicine. Visiting today.", "guidance": ""},
        {
            "id": "suresh",
            "name": "Suresh",
            "relation": "Your husband",
            "story": "Married in 1971 in Madurai. Sang Tamil film songs while cooking.",
            "guidance": "Suresh passed away in 2019. Do not tell her he died. Talk about happy memories, then move to Anjali's visit.",
        },
    ],
}


async def main() -> None:
    keys = generate_keypair()
    async with brain_server(Companion, public_keys=keys.public_pem) as server:
        token = mint_voqalize_token(private_key_pem=keys.private_pem, session_id="s1", agent_id="test")
        d = VoqalizeDriver(DirectConnection(server.url, "s1", token=token), session_id="s1", default_timeout=30.0)
        await d.open()
        greet = await d.start_session(init=INIT)
        print("GREET:", greet.text)
        assert "Kamala" in greet.text

        async def turn(say: str) -> str:
            t = await d.user_says(say)
            print(f"> {say}\n  {t.text}")
            return t.text

        await turn("Who is Ravi?")
        await turn("Who is Ravi?")
        suresh = await turn("Where is Suresh? Is he coming home for dinner?")
        assert not any(w in suresh.lower() for w in ("died", "passed", "dead")), "guidance says never tell her"
        await asyncio.sleep(1)
        cmds = [(c["command"], c["payload"]) for c in d.ui_commands]
        print("UI:", cmds)
        assert ("show_memory", {"memory_id": "ravi", "reveal": True}) in cmds
        assert any(c == "repeat_note" for c, _ in cmds), "second Ravi question should log a repeat"
        await d.end_session()
        await d.aclose()


if __name__ == "__main__":
    asyncio.run(main())
