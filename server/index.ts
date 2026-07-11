import { run } from "@openai/agents";
import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { buildAgentPrompt, trainingDeskAgent } from "./agent/trainingAgent";
import { trainingRecordings } from "./catalog";
import { config, requireOpenAIKey } from "./env";
import { traceTrainingDeskRun } from "./observability";
import { createStatusWorkbookFile, sendTrainingStatusEmail } from "./tools/trainingTools";

const app = express();
app.use(cors({ origin: [config.frontendOrigin, "http://localhost:5173"] }));
app.use(express.json({ limit: "1mb" }));

const profileSchema = z.object({
  name: z.string().min(1),
  sapid: z.string().min(3),
  learner_type: z.enum(["new_joiner", "existing_member"]),
  topic: z.string().nullable().optional(),
  completed_recordings: z.array(z.string()).default([])
});

const agentRequestSchema = z.object({
  profile: profileSchema,
  message: z.string().min(1),
  conversation_id: z.string().optional()
});

const statusRequestSchema = z.object({
  profile: profileSchema,
  summary: z.string(),
  email_to: z.string().email().optional()
});

function jsonLine(event: string, data: unknown) {
  return `${JSON.stringify({ event, data })}\n`;
}

function describeSdkEvent(event: unknown) {
  if (!event || typeof event !== "object") return null;
  const typed = event as {
    type?: string;
    name?: string;
    item?: { name?: string; type?: string };
    data?: { type?: string; delta?: string };
  };
  if (typed.type === "raw_model_stream_event" && typed.data?.type === "response.output_text.delta") {
    return { kind: "delta", text: typed.data.delta ?? "" };
  }
  if (typed.type?.includes("tool") || typed.name?.includes("tool") || typed.item?.type?.includes("tool")) {
    return { kind: "tool", name: typed.name ?? typed.item?.name ?? typed.type, item: typed };
  }
  return null;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "training-desk",
    model: config.model,
    openai_key_configured: Boolean(process.env.OPENAI_API_KEY)
  });
});

app.get("/api/recordings", (_req, res) => {
  res.json(trainingRecordings());
});

app.post("/api/agent/stream", async (req, res) => {
  try {
    requireOpenAIKey();
    const input = agentRequestSchema.parse(req.body);
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.flushHeaders?.();
    res.write(jsonLine("status", { message: "Starting Training Desk run" }));

    await traceTrainingDeskRun(async () => {
      const stream = await run(trainingDeskAgent, buildAgentPrompt(input), { stream: true });
      let sawText = false;
      for await (const event of stream) {
        const described = describeSdkEvent(event);
        if (!described) continue;
        if (described.kind === "delta") {
          sawText = true;
          res.write(jsonLine("delta", { text: described.text }));
        }
        if (described.kind === "tool") {
          res.write(jsonLine("tool", { name: described.name, item: described.item }));
        }
      }
      await stream.completed;
      if (!sawText && stream.finalOutput) {
        res.write(jsonLine("delta", { text: stream.finalOutput }));
      }
      res.write(jsonLine("done", { final: stream.finalOutput ?? "" }));
    });
    res.end();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    if (!res.headersSent) {
      res.status(500).json({ detail: message });
      return;
    }
    res.write(jsonLine("error", { message }));
    res.end();
  }
});

app.post("/api/status/export", (req, res) => {
  const input = statusRequestSchema.parse(req.body);
  const workbook = createStatusWorkbookFile({
    name: input.profile.name,
    sapid: input.profile.sapid,
    learnerType: input.profile.learner_type,
    requirementSummary: input.summary,
    completedRecordingIds: input.profile.completed_recordings
  });
  res.json(workbook);
});

app.post("/api/status/email", (req, res) => {
  const input = statusRequestSchema.parse(req.body);
  const workbook = createStatusWorkbookFile({
    name: input.profile.name,
    sapid: input.profile.sapid,
    learnerType: input.profile.learner_type,
    requirementSummary: input.summary,
    completedRecordingIds: input.profile.completed_recordings
  });
  const email = sendTrainingStatusEmail({
    toEmail: input.email_to ?? config.adminEmail,
    subject: `Training Desk status - ${input.profile.name} (${input.profile.sapid})`,
    body: input.summary,
    attachmentPath: workbook.path
  });
  res.json({
    workbook,
    email
  });
});

app.get("/api/status/download/:filename", (req, res) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(process.cwd(), "training_logs", filename);
  if (!fs.existsSync(filePath) || !filename.endsWith(".xls")) {
    res.status(404).json({ detail: "Workbook not found." });
    return;
  }
  res.download(filePath, filename);
});

app.listen(config.port, "127.0.0.1", () => {
  console.log(`Training Desk API listening on http://127.0.0.1:${config.port}`);
});
