# Training Desk Validation Checklist

Use this checklist for manual acceptance and regression checks.

## Agent

- New joiner with no completed recordings gets `TD-001` as the first recording.
- New joiner with `TD-001` completed gets `TD-002` next.
- Existing member with no topic is asked for a topic or shown the available list.
- Existing member with `support` topic gets the support recording.
- Stream includes at least one `tool` event and one `delta` event.
- The final answer includes next action, recording link, owner, and completion checkpoint.
- The agent does not invent SharePoint URLs outside the catalog.

## Frontend

- Name and SAPID inputs are visible in the first viewport.
- New joiner and Existing segmented controls update the recording list.
- Topic search filters recording rows.
- Completion toggles update progress without layout shift.
- Agent output streams into the dark transcript panel.
- Tool events render as compact chips below the transcript.
- Export opens the generated workbook download.
- Email admin action reports dry-run or sent status.
- Mobile layout stacks panels without clipped text or horizontal overflow.

## Backend And Tools

- `/api/health` returns `ok=true` and `openai_key_configured`.
- `/api/recordings` returns the configured catalog.
- `/api/agent/stream` returns NDJSON events.
- `/api/status/export` creates an Excel-compatible `.xls` file under `training_logs/`.
- `/api/status/email` attaches the workbook and uses dry-run unless `TRAINING_EMAIL_MODE=outlook`.
- Tests pass with `pytest`.
