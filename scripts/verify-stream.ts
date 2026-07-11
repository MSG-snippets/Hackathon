const API_URL = process.env.TRAINING_DESK_API_URL ?? "http://127.0.0.1:8000/api/agent/stream";

export {};

const payload = {
  profile: {
    name: "Asha Rao",
    sapid: "123456",
    learner_type: "new_joiner",
    topic: null,
    completed_recordings: []
  },
  message: "Create my onboarding training plan. Use the training status and checklist tools.",
  conversation_id: "verify-123456"
};

const response = await fetch(API_URL, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload)
});

if (!response.ok || !response.body) {
  throw new Error(`Expected streamed response, received HTTP ${response.status}: ${await response.text()}`);
}

let buffer = "";
let sawTool = false;
let sawDelta = false;
let textCharacters = 0;
const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) {
    if (!line.trim()) continue;
    const event = JSON.parse(line);
    if (event.event === "tool") sawTool = true;
    if (event.event === "delta") {
      sawDelta = true;
      textCharacters += String(event.data?.text ?? "").length;
    }
  }
}

if (!sawTool || !sawDelta) {
  throw new Error(`Stream verification failed: tool=${sawTool}, delta=${sawDelta}, textCharacters=${textCharacters}`);
}

console.log(`Stream verification passed: tool=${sawTool}, delta=${sawDelta}, textCharacters=${textCharacters}`);
