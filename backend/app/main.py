from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
from typing import AsyncIterator

from agents import Runner
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from openai.types.responses import ResponseTextDeltaEvent

from .agent_setup import build_training_agent, session_for, trace, trace_name
from .schemas import AgentRequest, StatusWorkbookRequest
from .tools import ADMIN_EMAIL, create_status_workbook, email_training_status
from .training_catalog import training_recordings

load_dotenv(".env.local")
load_dotenv(".env")

app = FastAPI(title="Training Desk API", version="0.1.0")
frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://127.0.0.1:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_origin, "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _json_line(event: str, data: dict) -> str:
    return json.dumps({"event": event, "data": data}, ensure_ascii=True) + "\n"


@app.get("/api/health")
async def health() -> dict:
    return {
        "ok": True,
        "service": "training-desk",
        "openai_key_configured": bool(os.getenv("OPENAI_API_KEY")),
        "model": os.getenv("OPENAI_MODEL", "gpt-5.6"),
    }


@app.get("/api/recordings")
async def recordings() -> list[dict]:
    return [recording.model_dump() for recording in training_recordings()]


@app.post("/api/agent/stream")
async def agent_stream(request: AgentRequest) -> StreamingResponse:
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(status_code=500, detail="OPENAI_API_KEY is not configured for the backend process.")

    agent = build_training_agent()
    session = session_for(request.conversation_id, request.profile)
    user_payload = {
        "profile": request.profile.model_dump(),
        "user_message": request.message,
        "admin_email": ADMIN_EMAIL,
    }

    async def stream() -> AsyncIterator[str]:
        yield _json_line("status", {"message": "Starting Training Desk run"})
        try:
            with trace(trace_name(request.profile)):
                result = Runner.run_streamed(
                    agent,
                    json.dumps(user_payload, ensure_ascii=True),
                    session=session,
                )
                async for event in result.stream_events():
                    if event.type == "raw_response_event" and isinstance(event.data, ResponseTextDeltaEvent):
                        yield _json_line("delta", {"text": event.data.delta})
                    elif event.type == "run_item_stream_event":
                        item_name = getattr(event, "name", "")
                        item = getattr(event, "item", None)
                        if item_name in {"tool_called", "tool_output"}:
                            raw_item = item.model_dump() if hasattr(item, "model_dump") else str(item)
                            yield _json_line("tool", {"name": item_name, "item": raw_item})
                    await asyncio.sleep(0)
                yield _json_line("done", {"final": result.final_output})
        except Exception as exc:
            yield _json_line("error", {"message": str(exc)})

    return StreamingResponse(stream(), media_type="application/x-ndjson")


@app.post("/api/status/export")
async def export_status(request: StatusWorkbookRequest) -> dict:
    result_json = create_status_workbook(
        request.profile.name,
        request.profile.sapid,
        request.profile.learner_type,
        request.summary,
        request.profile.completed_recordings,
    )
    return json.loads(result_json)


@app.post("/api/status/email")
async def send_status(request: StatusWorkbookRequest) -> dict:
    workbook = json.loads(
        create_status_workbook(
            request.profile.name,
            request.profile.sapid,
            request.profile.learner_type,
            request.summary,
            request.profile.completed_recordings,
        )
    )
    email_result = json.loads(
        email_training_status(
            request.email_to or ADMIN_EMAIL,
            f"Training Desk status - {request.profile.name} ({request.profile.sapid})",
            request.summary,
            workbook["path"],
        )
    )
    return {"workbook": workbook, "email": email_result}


@app.get("/api/status/download/{filename}")
async def download_status(filename: str) -> FileResponse:
    path = Path("training_logs") / filename
    if not path.exists() or path.suffix.lower() != ".xlsx":
        raise HTTPException(status_code=404, detail="Workbook not found.")
    return FileResponse(path, filename=filename)
