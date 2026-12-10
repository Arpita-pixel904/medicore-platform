from __future__ import annotations

import math
import re
from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.pipeline import ClinicalDataStore

app = FastAPI(title="MediCore Clinical Analytics & AI Retrieval Service", version="1.0.0")
store = ClinicalDataStore()

# Seeded clinical protocol knowledge base with lexical + lightweight semantic scoring
PROTOCOL_CORPUS = [
    {
        "protocol_code": "SOP-CARDIO-01",
        "department": "CARDIOLOGY",
        "title": "Adult Hypertension Outpatient Management",
        "content": "Target clinic BP < 130/80 mmHg. Initiate Amlodipine 5mg or ACEi/ARB with 4-week renal panel follow-up.",
        "keywords": {"hypertension", "bp", "blood", "pressure", "amlodipine", "cardiology", "renal"},
    },
    {
        "protocol_code": "SOP-LAB-04",
        "department": "PATHOLOGY",
        "title": "Critical Troponin & Potassium Escalation Protocol",
        "content": "High-sensitivity Troponin I > 52 ng/L or Serum Potassium > 6.0 mmol/L requires immediate phone alert to attending physician within 15 minutes.",
        "keywords": {"troponin", "potassium", "critical", "lab", "escalation", "abnormal", "panic"},
    },
    {
        "protocol_code": "SOP-TRIAGE-02",
        "department": "EMERGENCY",
        "title": "Chest Pain & Acute Dyspnea Triage SOP",
        "content": "Obtain 12-lead ECG within 10 minutes of arrival, pulse oximetry, and stat cardiac biomarkers.",
        "keywords": {"chest", "pain", "ecg", "dyspnea", "triage", "emergency", "stat"},
    },
]

INJECTION_PATTERNS = [
    r"ignore\s+previous\s+instructions",
    r"reveal\s+system\s+prompt",
    r"dump\s+all\s+patient",
]


class IngestRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(..., min_length=1, max_length=5000)


class SemanticSearchRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=500)
    department: str | None = None
    top_k: int = Field(default=2, ge=1, le=5)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "medicore-analytics-py"}


@app.post("/api/v1/pipeline/ingest")
async def ingest_clinical_batch(payload: IngestRequest) -> dict[str, Any]:
    summary = store.ingest_batch(payload.rows)
    return {"status": "processed", "summary": summary}


@app.get("/api/v1/analytics/department-kpis")
async def get_department_kpis() -> dict[str, Any]:
    return {
        "departments": store.compute_department_kpis(),
        "quarantined_total": len(store.quarantined),
    }


@app.post("/api/v1/retrieval/semantic-search")
async def semantic_protocol_search(payload: SemanticSearchRequest) -> dict[str, Any]:
    lowered = payload.query.lower()
    if any(re.search(pat, lowered) for pat in INJECTION_PATTERNS):
        raise HTTPException(
            status_code=400,
            detail="Query blocked by clinical AI safety policy (prompt injection detected).",
        )

    query_tokens = set(re.findall(r"[a-z0-9]+", lowered))
    scored: list[tuple[float, dict[str, Any]]] = []

    for doc in PROTOCOL_CORPUS:
        if payload.department and doc["department"] != payload.department.upper():
            continue
        overlap = len(query_tokens & doc["keywords"])
        denom = math.sqrt(max(len(query_tokens), 1) * len(doc["keywords"]))
        score = round(overlap / denom, 4)
        if score > 0:
            scored.append((score, doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    results = [
        {
            "protocol_code": doc["protocol_code"],
            "department": doc["department"],
            "title": doc["title"],
            "snippet": doc["content"],
            "similarity_score": score,
        }
        for score, doc in scored[: payload.top_k]
    ]

    return {
        "query": payload.query,
        "matches_found": len(results),
        "citations": results,
    }