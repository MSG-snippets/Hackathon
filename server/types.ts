export type LearnerType = "new_joiner" | "existing_member";

export type LearnerProfile = {
  name: string;
  sapid: string;
  learner_type: LearnerType;
  topic?: string | null;
  completed_recordings: string[];
};

export type AgentRequest = {
  profile: LearnerProfile;
  message: string;
  conversation_id?: string;
};

export type Recording = {
  id: string;
  title: string;
  topic: string;
  audience: Array<LearnerType | "all">;
  duration_minutes: number;
  priority: number;
  sharepoint_url: string;
  owner: string;
};
