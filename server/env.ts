import dotenv from "dotenv";
import path from "node:path";

const root = process.cwd();
for (const envPath of [".env.local", ".env"]) {
  dotenv.config({ path: path.join(root, envPath), override: false, quiet: true });
}

export function requireOpenAIKey() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured for the backend process.");
  }
}

export const config = {
  port: Number(process.env.PORT ?? 8000),
  model: process.env.OPENAI_MODEL ?? "gpt-5.6",
  adminEmail: process.env.TRAINING_ADMIN_EMAIL ?? "santhoshgupta143@outlook.com",
  emailMode: process.env.TRAINING_EMAIL_MODE ?? "dry-run",
  sharePointBaseUrl: (process.env.TRAINING_SHAREPOINT_BASE_URL ?? "https://contoso.sharepoint.com/sites/training").replace(/\/$/, ""),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://127.0.0.1:5173"
};
