import { withTrace } from "@openai/agents";

export async function traceTrainingDeskRun<T>(run: () => Promise<T>) {
  return withTrace("Training Desk streamed run", async () => run());
}
