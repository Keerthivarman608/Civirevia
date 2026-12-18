"""The public request types deliberately omit all server-owned evidence and dates."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class Login(Input):
    role: Literal["Officer", "Supervisor"]
    code: str = Field(min_length=1, max_length=128)


class Complaint(Input):
    text: str = Field(min_length=1, max_length=2000)
    ward: str = Field(default="", max_length=8)
    landmark: str = Field(default="", max_length=80)
    asset_id: str = Field(default="", max_length=32)


Answer = Literal["", "NEVER_STOPPED", "STOPPED_THEN_RETURNED", "UNSURE"]


class Preview(Input):
    report: Complaint
    answer: Answer = ""


class Write(Input):
    request: str = Field(pattern=r"^[a-zA-Z0-9_-]{16,80}$")


class PublicIntake(Write):
    report: Complaint


class Intake(Write, Preview):
    note: str = Field(default="", max_length=400)


class Restore(Input):
    answer: Answer = ""


class Receipt(Input):
    receipt: str = Field(min_length=1, max_length=80)


class Feedback(Write, Receipt):
    rev: int = Field(ge=1)
    response: Literal["Fixed", "Never stopped", "Returned"]


class Change(Write):
    rev: int = Field(ge=1)
    note: str = Field(default="", max_length=400)


class Review(Change, Restore):
    fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    choice: Literal["Link", "Separate", "Reject"]
    priority: Literal["NORMAL", "HIGH", "CRITICAL"] | None = None
    department: str = Field(min_length=1, max_length=40)


class Progress(Change):
    status: Literal["In progress", "Resolved", "Reopened"]
    message: str = Field(min_length=1, max_length=200)


class Notice(BaseModel):
    at: str
    status: str
    message: str


class PublicHistory(BaseModel):
    id: str
    rev: int
    status: str
    department: str
    updates: list[Notice]
