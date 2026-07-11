from __future__ import annotations

import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from agents import function_tool
from openpyxl import Workbook

from .training_catalog import training_recordings

LOG_DIR = Path("training_logs")
ADMIN_EMAIL = os.getenv("TRAINING_ADMIN_EMAIL", "santhoshgupta143@outlook.com")


def _safe_filename(value: str) -> str:
    return "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in value).strip("_") or "learner"


def _recording_rows() -> list[dict[str, Any]]:
    return [recording.model_dump() for recording in training_recordings()]


@function_tool
def list_training_recordings(topic: str | None = None, learner_type: str | None = None) -> str:
    """Return available SharePoint training recordings, optionally filtered by topic and learner type."""
    rows = _recording_rows()
    if topic:
        normalized_topic = topic.strip().lower()
        rows = [
            row
            for row in rows
            if normalized_topic in row["topic"].lower() or normalized_topic in row["title"].lower()
        ]
    if learner_type:
        rows = [
            row
            for row in rows
            if "all" in row["audience"] or learner_type in row["audience"]
        ]
    rows.sort(key=lambda row: (row["priority"], row["title"]))
    return json.dumps(rows, indent=2)


@function_tool
def extract_training_status(
    name: str,
    sapid: str,
    learner_type: str,
    completed_recording_ids: list[str] | None = None,
    requested_topic: str | None = None,
) -> str:
    """Compute learner training progress and the next recommended recording."""
    completed = set(completed_recording_ids or [])
    applicable = [
        row
        for row in _recording_rows()
        if "all" in row["audience"] or learner_type in row["audience"]
    ]
    if requested_topic:
        topic = requested_topic.strip().lower()
        matching = [
            row for row in applicable if topic in row["topic"].lower() or topic in row["title"].lower()
        ]
        if matching:
            applicable = matching
    applicable.sort(key=lambda row: (row["priority"], row["title"]))
    remaining = [row for row in applicable if row["id"] not in completed]
    status = {
        "name": name,
        "sapid": sapid,
        "learner_type": learner_type,
        "completed_count": len(completed.intersection({row["id"] for row in applicable})),
        "total_required": len(applicable),
        "completion_percent": round(
            100 * len(completed.intersection({row["id"] for row in applicable})) / max(len(applicable), 1)
        ),
        "next_recording": remaining[0] if remaining else None,
        "remaining_recordings": remaining,
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }
    return json.dumps(status, indent=2)


@function_tool
def generate_training_checklist(learner_type: str, topic: str | None = None) -> str:
    """Generate a practical completion checklist for the learner."""
    rows = _recording_rows()
    if topic:
        normalized_topic = topic.strip().lower()
        rows = [
            row
            for row in rows
            if normalized_topic in row["topic"].lower() or normalized_topic in row["title"].lower()
        ]
    rows = [
        row
        for row in rows
        if "all" in row["audience"] or learner_type in row["audience"]
    ]
    rows.sort(key=lambda row: (row["priority"], row["title"]))
    checklist = [
        {
            "step": index + 1,
            "recording_id": row["id"],
            "title": row["title"],
            "action": "Watch recording, note doubts, and mark complete in Training Desk.",
            "sharepoint_url": row["sharepoint_url"],
        }
        for index, row in enumerate(rows)
    ]
    return json.dumps(checklist, indent=2)


@function_tool
def create_status_workbook(
    name: str,
    sapid: str,
    learner_type: str,
    requirement_summary: str,
    completed_recording_ids: list[str] | None = None,
) -> str:
    """Create an Excel status workbook for the learner and return its local path."""
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    completed = set(completed_recording_ids or [])
    filename = f"{_safe_filename(sapid)}_{_safe_filename(name)}_training_status.xlsx"
    path = LOG_DIR / filename

    wb = Workbook()
    ws = wb.active
    ws.title = "Training Status"
    ws.append(["Name", name])
    ws.append(["SAPID", sapid])
    ws.append(["Learner Type", learner_type])
    ws.append(["Requirement", requirement_summary])
    ws.append(["Generated At UTC", datetime.now(timezone.utc).isoformat()])
    ws.append([])
    ws.append(["Recording ID", "Title", "Topic", "Priority", "Status", "SharePoint URL", "Owner"])
    for row in sorted(_recording_rows(), key=lambda item: (item["priority"], item["title"])):
        status = "Completed" if row["id"] in completed else "Pending"
        ws.append([row["id"], row["title"], row["topic"], row["priority"], status, row["sharepoint_url"], row["owner"]])
    for column in ws.columns:
        max_length = max(len(str(cell.value or "")) for cell in column)
        ws.column_dimensions[column[0].column_letter].width = min(max(max_length + 2, 14), 72)
    wb.save(path)
    return json.dumps({"path": str(path.resolve()), "filename": filename})


@function_tool
def email_training_status(
    to_email: str,
    subject: str,
    body: str,
    attachment_path: str | None = None,
) -> str:
    """Send or dry-run an email about learner status or existing-user training requirements."""
    mode = os.getenv("TRAINING_EMAIL_MODE", "dry-run").lower()
    result: dict[str, Any] = {
        "to": to_email,
        "subject": subject,
        "mode": mode,
        "attachment_path": attachment_path,
        "sent": False,
    }
    if mode != "outlook":
        result["note"] = "Dry run. Set TRAINING_EMAIL_MODE=outlook on Windows with Outlook configured to send."
        return json.dumps(result, indent=2)

    if os.name != "nt":
        result["error"] = "Outlook COM sending is only supported on Windows."
        return json.dumps(result, indent=2)

    script = """
$ErrorActionPreference = 'Stop'
$outlook = New-Object -ComObject Outlook.Application
$mail = $outlook.CreateItem(0)
$mail.To = $env:TRAINING_EMAIL_TO
$mail.Subject = $env:TRAINING_EMAIL_SUBJECT
$mail.Body = $env:TRAINING_EMAIL_BODY
if ($env:TRAINING_EMAIL_ATTACHMENT -and (Test-Path -LiteralPath $env:TRAINING_EMAIL_ATTACHMENT)) {
  [void]$mail.Attachments.Add($env:TRAINING_EMAIL_ATTACHMENT)
}
$mail.Send()
"""
    env = os.environ.copy()
    env.update(
        {
            "TRAINING_EMAIL_TO": to_email,
            "TRAINING_EMAIL_SUBJECT": subject,
            "TRAINING_EMAIL_BODY": body,
            "TRAINING_EMAIL_ATTACHMENT": attachment_path or "",
        }
    )
    completed = subprocess.run(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
        env=env,
        text=True,
        capture_output=True,
        timeout=30,
        check=False,
    )
    result["sent"] = completed.returncode == 0
    if completed.returncode != 0:
        result["error"] = (completed.stderr or completed.stdout).strip()[:1000]
    return json.dumps(result, indent=2)


TOOLS = [
    list_training_recordings,
    extract_training_status,
    generate_training_checklist,
    create_status_workbook,
    email_training_status,
]
