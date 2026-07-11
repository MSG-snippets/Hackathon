import { tool } from "@openai/agents";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { trainingRecordings } from "../catalog";
import { config } from "../env";
import type { LearnerType, Recording } from "../types";

const learnerTypeSchema = z.enum(["new_joiner", "existing_member"]);
const logDir = path.join(process.cwd(), "training_logs");

function ensureLogDir() {
  fs.mkdirSync(logDir, { recursive: true });
}

function safeName(input: string) {
  return input.replace(/[^a-z0-9_-]+/gi, "_").replace(/^_+|_+$/g, "") || "learner";
}

function filteredRecordings(topic?: string | null, learnerType?: LearnerType): Recording[] {
  const normalizedTopic = topic?.trim().toLowerCase();
  return trainingRecordings()
    .filter((recording) => !learnerType || recording.audience.includes("all") || recording.audience.includes(learnerType))
    .filter((recording) => !normalizedTopic || recording.topic.includes(normalizedTopic) || recording.title.toLowerCase().includes(normalizedTopic))
    .sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
}

function xmlEscape(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function createStatusWorkbookFile(input: {
  name: string;
  sapid: string;
  learnerType: LearnerType;
  requirementSummary: string;
  completedRecordingIds?: string[];
}) {
  ensureLogDir();
  const completed = new Set(input.completedRecordingIds ?? []);
  const filename = `${safeName(input.sapid)}_${safeName(input.name)}_training_status.xls`;
  const filePath = path.join(logDir, filename);
  const rows = [
    ["Name", input.name],
    ["SAPID", input.sapid],
    ["Learner Type", input.learnerType],
    ["Requirement", input.requirementSummary],
    ["Generated At UTC", new Date().toISOString()],
    [],
    ["Recording ID", "Title", "Topic", "Priority", "Status", "SharePoint URL", "Owner"],
    ...trainingRecordings().map((recording) => [
      recording.id,
      recording.title,
      recording.topic,
      recording.priority,
      completed.has(recording.id) ? "Completed" : "Pending",
      recording.sharepoint_url,
      recording.owner
    ])
  ];
  const table = rows
    .map((row) => `<Row>${row.map((cell) => `<Cell><Data ss:Type="String">${xmlEscape(cell)}</Data></Cell>`).join("")}</Row>`)
    .join("");
  const workbook = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Training Status"><Table>${table}</Table></Worksheet>
</Workbook>`;
  fs.writeFileSync(filePath, workbook, "utf8");
  return { path: filePath, filename };
}

export function sendTrainingStatusEmail(input: {
  toEmail: string;
  subject: string;
  body: string;
  attachmentPath?: string | null;
}) {
  const result = {
    to: input.toEmail,
    subject: input.subject,
    mode: config.emailMode,
    attachment_path: input.attachmentPath,
    sent: false,
    note: ""
  };
  if (config.emailMode.toLowerCase() !== "outlook") {
    return { ...result, note: "Dry run. Set TRAINING_EMAIL_MODE=outlook on Windows with Outlook configured to send." };
  }
  const script = `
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
`;
  try {
    execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], {
      env: {
        ...process.env,
        TRAINING_EMAIL_TO: input.toEmail,
        TRAINING_EMAIL_SUBJECT: input.subject,
        TRAINING_EMAIL_BODY: input.body,
        TRAINING_EMAIL_ATTACHMENT: input.attachmentPath ?? ""
      },
      stdio: "pipe"
    });
    return { ...result, sent: true };
  } catch (error) {
    return { ...result, note: error instanceof Error ? error.message : "Outlook send failed" };
  }
}

export const listTrainingRecordingsTool = tool({
  name: "list_training_recordings",
  description: "Return available SharePoint training recordings, optionally filtered by topic and learner type.",
  parameters: z.object({ topic: z.string().nullable().optional(), learner_type: learnerTypeSchema.optional() }),
  async execute({ topic, learner_type }) {
    return filteredRecordings(topic, learner_type);
  }
});

export const extractTrainingStatusTool = tool({
  name: "extract_training_status",
  description: "Compute learner training progress and the next recommended recording.",
  parameters: z.object({
    name: z.string(),
    sapid: z.string(),
    learner_type: learnerTypeSchema,
    completed_recording_ids: z.array(z.string()).optional(),
    requested_topic: z.string().nullable().optional()
  }),
  async execute({ name, sapid, learner_type, completed_recording_ids = [], requested_topic }) {
    const applicable = filteredRecordings(requested_topic, learner_type);
    const applicableIds = new Set(applicable.map((recording) => recording.id));
    const completed = completed_recording_ids.filter((id) => applicableIds.has(id));
    const remaining = applicable.filter((recording) => !completed_recording_ids.includes(recording.id));
    return {
      name,
      sapid,
      learner_type,
      completed_count: completed.length,
      total_required: applicable.length,
      completion_percent: Math.round((completed.length / Math.max(applicable.length, 1)) * 100),
      next_recording: remaining[0] ?? null,
      remaining_recordings: remaining,
      checked_at: new Date().toISOString()
    };
  }
});

export const generateTrainingChecklistTool = tool({
  name: "generate_training_checklist",
  description: "Generate an ordered completion checklist for the learner.",
  parameters: z.object({ learner_type: learnerTypeSchema, topic: z.string().nullable().optional() }),
  async execute({ learner_type, topic }) {
    return filteredRecordings(topic, learner_type).map((recording, index) => ({
      step: index + 1,
      recording_id: recording.id,
      title: recording.title,
      action: "Watch recording, note doubts, and mark complete in Training Desk.",
      sharepoint_url: recording.sharepoint_url
    }));
  }
});

export const createStatusWorkbookTool = tool({
  name: "create_status_workbook",
  description: "Create an Excel-compatible training status workbook for the learner and return the local path.",
  parameters: z.object({
    name: z.string(),
    sapid: z.string(),
    learner_type: learnerTypeSchema,
    requirement_summary: z.string(),
    completed_recording_ids: z.array(z.string()).optional()
  }),
  async execute({ name, sapid, learner_type, requirement_summary, completed_recording_ids }) {
    return createStatusWorkbookFile({ name, sapid, learnerType: learner_type, requirementSummary: requirement_summary, completedRecordingIds: completed_recording_ids });
  }
});

export const emailTrainingStatusTool = tool({
  name: "email_training_status",
  description: "Send or dry-run an email about learner training status or existing-user requirements.",
  parameters: z.object({
    to_email: z.string().describe("Recipient email address."),
    subject: z.string(),
    body: z.string(),
    attachment_path: z.string().nullable().optional()
  }),
  async execute({ to_email, subject, body, attachment_path }) {
    return sendTrainingStatusEmail({ toEmail: to_email, subject, body, attachmentPath: attachment_path });
  }
});

export const trainingTools = [
  listTrainingRecordingsTool,
  extractTrainingStatusTool,
  generateTrainingChecklistTool,
  createStatusWorkbookTool,
  emailTrainingStatusTool
];
