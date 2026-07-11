import { config } from "./env";
import type { Recording } from "./types";

export function trainingRecordings(): Recording[] {
  const base = config.sharePointBaseUrl;
  const linkFor = (id: string) => `${base}#${id}`;
  return [
    {
      id: "TD-001",
      title: "Project overview and business context",
      topic: "project-overview",
      audience: ["all"],
      duration_minutes: 42,
      priority: 1,
      sharepoint_url: linkFor("TD-001"),
      owner: "Project PMO"
    },
    {
      id: "TD-002",
      title: "Architecture walkthrough and environments",
      topic: "architecture",
      audience: ["all"],
      duration_minutes: 58,
      priority: 2,
      sharepoint_url: linkFor("TD-002"),
      owner: "Solution Architecture"
    },
    {
      id: "TD-003",
      title: "Delivery workflow, Jira hygiene, and release gates",
      topic: "delivery-process",
      audience: ["all"],
      duration_minutes: 36,
      priority: 3,
      sharepoint_url: linkFor("TD-003"),
      owner: "Scrum Master"
    },
    {
      id: "TD-004",
      title: "Codebase setup and local debugging",
      topic: "engineering-setup",
      audience: ["all"],
      duration_minutes: 47,
      priority: 4,
      sharepoint_url: linkFor("TD-004"),
      owner: "Engineering Lead"
    },
    {
      id: "TD-005",
      title: "Security, compliance, and access responsibilities",
      topic: "security-compliance",
      audience: ["all"],
      duration_minutes: 31,
      priority: 5,
      sharepoint_url: linkFor("TD-005"),
      owner: "Security SPOC"
    },
    {
      id: "TD-006",
      title: "Support model, escalation path, and knowledge base",
      topic: "support",
      audience: ["all"],
      duration_minutes: 29,
      priority: 6,
      sharepoint_url: linkFor("TD-006"),
      owner: "Support Lead"
    }
  ];
}
