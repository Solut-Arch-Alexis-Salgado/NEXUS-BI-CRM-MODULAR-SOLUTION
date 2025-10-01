from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Query
from .stub_crm import (
    PipelineType,
    _compute_pull_metrics,
    _compute_pull_summary,
    _compute_push_metrics,
    _compute_push_summary,
)
from pydantic import BaseModel

DATA_DIR = Path(__file__).resolve().parent.parent / "stubs"


def _load_fixture(name: str):
    path = DATA_DIR / f"{name}.json"
    with path.open("r", encoding="utf-8") as file:
        return json.load(file)


class KpiValue(BaseModel):
    code: str
    label: str
    value: float
    unit: str
    deltaPct: float


class TerritoryPerformance(BaseModel):
    territory: str
    revenue: float
    orders: int


class PipelineSummary(BaseModel):
    totalLeads: int
    weightedPipeline: float
    forecastNext90Days: float
    stageCounts: dict[str, int]


class PipelineMetricSnapshot(BaseModel):
    stage: str
    leadCount: int
    totalValue: float
    conversionRate: float


class PullPipelineSummaryResponse(BaseModel):
    totalClients: int
    fulfilledRatio: float
    openOrders: int
    stageCounts: dict[str, int]


class PullPipelineMetric(BaseModel):
    status: str
    clientCount: int
    totalValue: float


class TopCustomer(BaseModel):
    customerId: str
    customerName: str
    territory: str
    revenue: float


class TopProduct(BaseModel):
    sku: str
    name: str
    revenue: float
    orders: int


class MixEntry(BaseModel):
    category: str
    territory: str
    value: float
    deltaAbs: float
    deltaPct: float
    share: float


class TrendPoint(BaseModel):
    date: str
    revenue: float
    deltaAbs: float
    deltaPct: float
    movingAvg3: float


class SeasonalityPoint(BaseModel):
    year: int
    month: int
    value: float
    coef: float
    stdev: float
    stability: float | None = None


class CohortRow(BaseModel):
    cohort: str
    periods: list[float]
    averageRevenue: list[float] | None = None


class RfmMixEntry(BaseModel):
    name: str
    value: float
    deltaPct: float


router = APIRouter(prefix="/analytics", tags=["Stub Analytics"])


@router.get("/kpis", response_model=list[KpiValue])
def get_kpis(
    scope: Optional[str] = Query(default=None),
    territory: Optional[str] = Query(default=None),
    from_: Optional[str] = Query(default=None, alias="from"),
    to: Optional[str] = None,
):
    # Parameters accepted for compatibility but ignored by stub
    _ = (scope, territory, from_, to)
    return [KpiValue(**item) for item in _load_fixture("analytics_kpis")]


@router.get("/territory-performance", response_model=list[TerritoryPerformance])
def get_territory_performance():
    return [TerritoryPerformance(**item) for item in _load_fixture("analytics_territory_performance")]


@router.get("/pipeline-summary", response_model=PipelineSummary | PullPipelineSummaryResponse)
def get_pipeline_summary(pipeline: PipelineType = Query(default="PUSH")):
    if pipeline == "PULL":
        return PullPipelineSummaryResponse(**_compute_pull_summary())
    return PipelineSummary(**_compute_push_summary())


@router.get("/pipeline-metrics", response_model=list[PipelineMetricSnapshot] | list[PullPipelineMetric])
def get_pipeline_metrics(pipeline: PipelineType = Query(default="PUSH")):
    if pipeline == "PULL":
        return [PullPipelineMetric(**row) for row in _compute_pull_metrics()]
    return [PipelineMetricSnapshot(**row) for row in _compute_push_metrics()]


@router.get("/top-customers", response_model=list[TopCustomer])
def get_top_customers():
    return [TopCustomer(**item) for item in _load_fixture("analytics_top_customers")]


@router.get("/top-products", response_model=list[TopProduct])
def get_top_products():
    return [TopProduct(**item) for item in _load_fixture("analytics_top_products")]


@router.get("/mix", response_model=list[MixEntry])
def get_mix():
    return [MixEntry(**item) for item in _load_fixture("analytics_mix")]


@router.get("/mix-rfm", response_model=list[RfmMixEntry])
def get_mix_rfm():
    return [RfmMixEntry(**item) for item in _load_fixture("analytics_mix_rfm")]


@router.get("/trend", response_model=list[TrendPoint])
def get_trend():
    return [TrendPoint(**item) for item in _load_fixture("analytics_trend")]


@router.get("/seasonality", response_model=list[SeasonalityPoint])
def get_seasonality():
    return [SeasonalityPoint(**item) for item in _load_fixture("analytics_seasonality")]


@router.get("/cohort", response_model=list[CohortRow])
def get_cohort(scope: str = Query(default="weekly")):
    raw = _load_fixture("analytics_cohort")
    if isinstance(raw, dict):
        dataset = raw.get(scope, raw.get("weekly", []))
    else:
        dataset = raw
    return [CohortRow(**item) for item in dataset]
