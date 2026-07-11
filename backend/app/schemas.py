from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


LearnerType = Literal["new_joiner", "existing_member"]


class LearnerProfile(BaseModel):
    name: str = Field(..., min_length=1)
    sapid: str = Field(..., min_length=3)
    learner_type: LearnerType
    topic: str | None = None
    completed_recordings: list[str] = Field(default_factory=list)


class AgentRequest(BaseModel):
    profile: LearnerProfile
    message: str = Field(..., min_length=1)
    conversation_id: str | None = None


class Recording(BaseModel):
    id: str
    title: str
    topic: str
    audience: list[LearnerType | Literal["all"]]
    duration_minutes: int
    priority: int
    sharepoint_url: str
    owner: str


class StatusWorkbookRequest(BaseModel):
    profile: LearnerProfile
    summary: str
    email_to: str | None = None
