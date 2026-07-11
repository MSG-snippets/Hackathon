from __future__ import annotations

import json

from backend.app.tools import extract_training_status, generate_training_checklist


def _invoke(tool, payload: dict) -> dict:
    raw = tool.on_invoke_tool(None, payload)  # type: ignore[attr-defined]
    return json.loads(raw)


def test_extract_training_status_prioritizes_next_recording() -> None:
    status = _invoke(
        extract_training_status,
        {
            "name": "Asha",
            "sapid": "123456",
            "learner_type": "new_joiner",
            "completed_recording_ids": ["TD-001"],
        },
    )
    assert status["next_recording"]["id"] == "TD-002"
    assert status["completion_percent"] > 0


def test_generate_training_checklist_filters_existing_topic() -> None:
    checklist = _invoke(
        generate_training_checklist,
        {"learner_type": "existing_member", "topic": "support"},
    )
    assert checklist[0]["recording_id"] == "TD-006"
    assert "sharepoint_url" in checklist[0]
