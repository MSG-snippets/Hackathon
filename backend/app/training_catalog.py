from __future__ import annotations

import os

from .schemas import Recording


def _base_url() -> str:
    return os.getenv("TRAINING_SHAREPOINT_BASE_URL", "https://contoso.sharepoint.com/sites/training").rstrip("/")


def training_recordings() -> list[Recording]:
    base = _base_url()
    return [
        Recording(
            id="TD-001",
            title="Project overview and business context",
            topic="project-overview",
            audience=["new_joiner", "existing_member"],
            duration_minutes=42,
            priority=1,
            sharepoint_url=f"{base}/recordings/project-overview",
            owner="Project PMO",
        ),
        Recording(
            id="TD-002",
            title="Architecture walkthrough and environments",
            topic="architecture",
            audience=["new_joiner", "existing_member"],
            duration_minutes=58,
            priority=2,
            sharepoint_url=f"{base}/recordings/architecture-walkthrough",
            owner="Solution Architecture",
        ),
        Recording(
            id="TD-003",
            title="Delivery workflow, Jira hygiene, and release gates",
            topic="delivery-process",
            audience=["new_joiner", "existing_member"],
            duration_minutes=36,
            priority=3,
            sharepoint_url=f"{base}/recordings/delivery-workflow",
            owner="Scrum Master",
        ),
        Recording(
            id="TD-004",
            title="Codebase setup and local debugging",
            topic="engineering-setup",
            audience=["new_joiner"],
            duration_minutes=47,
            priority=4,
            sharepoint_url=f"{base}/recordings/codebase-setup",
            owner="Engineering Lead",
        ),
        Recording(
            id="TD-005",
            title="Security, compliance, and access responsibilities",
            topic="security-compliance",
            audience=["new_joiner", "existing_member"],
            duration_minutes=31,
            priority=5,
            sharepoint_url=f"{base}/recordings/security-compliance",
            owner="Security SPOC",
        ),
        Recording(
            id="TD-006",
            title="Support model, escalation path, and knowledge base",
            topic="support",
            audience=["existing_member"],
            duration_minutes=29,
            priority=6,
            sharepoint_url=f"{base}/recordings/support-model",
            owner="Support Lead",
        ),
    ]
