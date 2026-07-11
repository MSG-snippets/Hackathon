from __future__ import annotations

import os
from pathlib import Path

from agents import Agent, SQLiteSession, trace
from dotenv import load_dotenv

from .schemas import LearnerProfile
from .tools import TOOLS

load_dotenv(".env.local")
load_dotenv(".env")

MODEL = os.getenv("OPENAI_MODEL", "gpt-5.6")
SESSION_DIR = Path("training_logs/sessions")
SESSION_DIR.mkdir(parents=True, exist_ok=True)


AGENT_INSTRUCTIONS = """
You are Training Desk, a training launch-planning agent for project onboarding.

Primary behavior:
- Always begin by using extract_training_status with the learner profile you receive.
- For new joiners, produce a prioritized sequential training plan. Present one recording at a time in order, including the next recording link, owner, estimated duration, completion checkpoint, and what to do after completion.
- For existing team members, ask for the required topic when missing. If a topic is present, show the most relevant recordings. If the user asks broadly, show the available recording list grouped by topic.
- Ask follow-up questions when name, SAPID, learner type, topic, or completed recordings are missing and materially affect the plan.
- Use generate_training_checklist when you recommend a plan with multiple recordings.
- Use create_status_workbook when the user asks to export/share status or when an admin notification is requested.
- Use email_training_status only when the user explicitly asks to email/share status or requirement details.

Communication style:
- Be concise and operational. Lead with the next action.
- Make the training flow easy to understand: current status, next recording, sequence, completion criteria, and follow-up question if needed.
- Never invent SharePoint URLs. Use only URLs returned by tools.
- Do not claim an email was sent unless email_training_status returns sent=true.
"""


def build_training_agent() -> Agent:
    return Agent(
        name="Training Desk",
        instructions=AGENT_INSTRUCTIONS,
        model=MODEL,
        tools=TOOLS,
    )


def session_for(conversation_id: str | None, profile: LearnerProfile) -> SQLiteSession:
    safe_id = conversation_id or f"{profile.sapid}-{profile.learner_type}"
    safe_id = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in safe_id)
    return SQLiteSession(safe_id, str(SESSION_DIR / "training_desk.sqlite3"))


def trace_name(profile: LearnerProfile) -> str:
    return f"Training Desk - {profile.learner_type} - {profile.sapid}"


__all__ = ["build_training_agent", "session_for", "trace", "trace_name"]
