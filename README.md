# Training Desk

Training Desk is a launch-planning agent app for project training. It uses the current OpenAI Agents SDK on a TypeScript/Express backend and a React/Vite frontend with streamed agent responses.

## What It Does

- Captures learner name, SAPID, and whether the user is a new joiner or existing team member.
- Shows configurable SharePoint training recording links in the UI.
- For new joiners, returns a prioritized sequential plan and the next recording to complete.
- For existing members, asks for a topic when needed or lists available recordings.
- Uses Agents SDK function tools for recording lookup, training status extraction, checklist generation, Excel workbook creation, and admin email notification.
- Streams model text deltas and tool events back to the frontend.
- Creates Excel status workbooks under `training_logs/`.
- Supports email delivery through Outlook COM on Windows, or safe dry-run mode by default.
- Uses Agents SDK tracing, enabled by default, with a named trace around each streamed run.

## Project Structure

```text
backend/
  app/
    agent_setup.py       # Agent definition, model, instructions, session/tracing setup
    main.py              # FastAPI routes and streaming NDJSON endpoint
    schemas.py           # Request/response models
    tools.py             # Agents SDK function tools, Excel, email pattern
    training_catalog.py  # SharePoint recording catalog
  tests/
    test_health.py
    test_tools.py
server/
  agent/trainingAgent.ts # Runnable TypeScript Agents SDK agent
  tools/trainingTools.ts # Runnable function tools, Excel export, email pattern
  index.ts               # Express API and streamed NDJSON endpoint
frontend/
  src/
    main.tsx             # React app and streaming client
    styles.css           # UI system
  package.json
  vite.config.ts
```

## Local Setup

Install Node dependencies:

```powershell
npm install
```

Create a local env file from the template:

```powershell
Copy-Item .env.example .env.local
```

Set these values in `.env.local`:

```text
OPENAI_API_KEY=<set locally in .env; do not commit>
OPENAI_MODEL=gpt-5.6
TRAINING_ADMIN_EMAIL=santhoshgupta143@outlook.com
TRAINING_EMAIL_MODE=dry-run
TRAINING_SHAREPOINT_BASE_URL=https://contoso.sharepoint.com/sites/training/Shared%20Documents/Recordings
FRONTEND_ORIGIN=http://127.0.0.1:5173
```

`TRAINING_EMAIL_MODE=dry-run` records the email result without sending. Set `TRAINING_EMAIL_MODE=outlook` only on Windows machines with Outlook configured and when you want the `/api/status/email` route or email tool to send a real message.

## Run Locally

Start the backend:

```powershell
npm run start
```

Start the frontend in another terminal:

```powershell
npm run dev:web
```

Open `http://127.0.0.1:5173`.

## End-To-End Stream Check

The required verification is a real streamed request through the local API, not just `/api/health`:

```powershell
$body = @{
  profile = @{
    name = "Asha"
    sapid = "123456"
    learner_type = "new_joiner"
    topic = $null
    completed_recordings = @()
  }
  message = "Create my onboarding training plan and call the tools you need."
  conversation_id = "smoke-123456"
} | ConvertTo-Json -Depth 6

Invoke-WebRequest `
  -Uri "http://127.0.0.1:8000/api/agent/stream" `
  -Method POST `
  -ContentType "application/json" `
  -Body $body
```

Passing output includes at least one line with `"event":"tool"` and at least one line with `"event":"delta"`.

You can also run:

```powershell
npm run verify:stream
```

## Validation Checklist

- Agent behavior:
  - New joiner receives a sequential prioritized plan.
  - Existing member without a topic gets a follow-up question.
  - Existing member with a topic gets relevant recordings.
  - Agent calls `extract_training_status` at the start of a run.
  - Multi-recording plans call `generate_training_checklist`.
  - Email is sent only after explicit user request or UI email action.

- Frontend flow:
  - Name and SAPID are required before asking the agent.
  - Learner type changes the visible recording list.
  - Topic search filters recordings.
  - Completed recordings update the progress bar.
  - Streamed deltas appear progressively.
  - Tool events appear as chips during live runs.
  - Export creates and downloads an Excel workbook.

- Tool outputs:
  - Recording lookup returns only configured SharePoint URLs.
  - Status extraction reports next recording and completion percent.
  - Checklist includes ordered steps and links.
  - Workbook contains learner profile, requirement summary, and recording status rows.
  - Email tool returns `sent=true` only for successful Outlook delivery.

## Notes

The default model follows the current OpenAI model guidance and uses `gpt-5.6`. Override with `OPENAI_MODEL` if your account or environment uses a different available model.

The `backend/` Python scaffold mirrors the same app boundaries for teams that prefer the Python Agents SDK. The runnable path in this workspace is the TypeScript backend under `server/`, because the local environment already had the TypeScript Agents SDK dependencies available while Python package installation was blocked by network/index access.
