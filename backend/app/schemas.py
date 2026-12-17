from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator

BusinessClass = Literal["restaurant", "fitness_center", "power_generation"]
LimitOption = Literal[1000000, 2000000, 5000000]
BrokerId = Field(default=None, min_length=1, max_length=40, pattern=r"^[A-Za-z0-9_-]+$",
                 description="Broker the record belongs to. Broker-scoped callers may omit it.")
LossType = Literal["property_fire", "business_interruption", "liability_slip_fall", "equipment_breakdown"]


class SubmissionIn(BaseModel):
    business_name: str = Field(min_length=2, max_length=200)
    state: str = Field(min_length=2, max_length=2, pattern=r"^[A-Za-z]{2}$")
    business_class: BusinessClass
    exposure: float = Field(gt=0, description="Units depend on class: revenue, members, or MW")
    limit: LimitOption
    loss_count_5y: int = Field(ge=0, le=20)
    years_in_business: int = Field(ge=0, le=150)
    fire_suppression: bool = False
    alarm_monitored: bool = False
    broker_id: str | None = BrokerId


class RatePreviewIn(SubmissionIn):
    rule_version: str | None = Field(default=None, max_length=40)


class BatchIn(BaseModel):
    items: list[SubmissionIn] = Field(min_length=1, max_length=500)


class ClaimIn(BaseModel):
    submission_id: str | None = None
    broker_id: str | None = BrokerId
    loss_type: LossType
    date_of_loss: date
    reported_date: date
    reported_amount: float = Field(gt=0)
    description: str = Field(min_length=10, max_length=2000)

    @model_validator(mode="after")
    def reported_after_loss(self):
        if self.reported_date < self.date_of_loss:
            raise ValueError("reported_date cannot be before date_of_loss")
        return self


class ResolutionIn(BaseModel):
    decision: Literal["quote", "decline"]
    premium: float | None = Field(default=None, gt=0, le=100_000_000)
    reason: str = Field(max_length=500)

    @model_validator(mode="after")
    def check(self):
        self.reason = self.reason.strip()
        if len(self.reason) < 10:
            raise ValueError("reason must be at least 10 characters")
        if self.decision == "quote" and self.premium is None:
            raise ValueError("premium is required to approve a referral")
        if self.decision == "decline" and self.premium is not None:
            raise ValueError("premium must be omitted when declining")
        return self


class BindIn(BaseModel):
    effective_date: date | None = None
