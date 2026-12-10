from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


@dataclass
class ClinicalRecord:
    record_id: str
    department: str
    event_type: str  # "ENCOUNTER" | "LAB_RESULT"
    turnaround_minutes: float
    is_abnormal: bool
    recorded_at: datetime


@dataclass
class ClinicalDataStore:
    records: dict[str, ClinicalRecord] = field(default_factory=dict)
    quarantined: list[dict[str, Any]] = field(default_factory=list)

    def ingest_batch(self, raw_rows: list[dict[str, Any]]) -> dict[str, Any]:
        inserted = 0
        updated = 0
        quarantined_now = 0

        for row in raw_rows:
            parsed, error = self._validate_row(row)
            if error or parsed is None:
                quarantined_now += 1
                self.quarantined.append({"row": row, "reason": error})
                continue

            if parsed.record_id in self.records:
                updated += 1
            else:
                inserted += 1
            # Idempotent upsert by record_id
            self.records[parsed.record_id] = parsed

        return {
            "total_received": len(raw_rows),
            "inserted": inserted,
            "deduplicated_updated": updated,
            "quarantined": quarantined_now,
            "total_valid_store_size": len(self.records),
        }

    def _validate_row(self, row: dict[str, Any]) -> tuple[ClinicalRecord | None, str | None]:
        record_id = str(row.get("record_id", "")).strip()
        department = str(row.get("department", "")).strip().upper()
        event_type = str(row.get("event_type", "")).strip().upper()

        if not record_id:
            return None, "Missing record_id"
        if not department:
            return None, "Missing department"
        if event_type not in {"ENCOUNTER", "LAB_RESULT"}:
            return None, f"Unsupported event_type: {event_type}"

        try:
            tat = float(row.get("turnaround_minutes", -1))
        except (TypeError, ValueError):
            return None, "Non-numeric turnaround_minutes"

        if tat < 0 or tat > 10080:
            return None, "turnaround_minutes out of realistic clinical bounds (0..10080)"

        raw_ts = str(row.get("recorded_at", "")).strip()
        try:
            recorded_at = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
        except ValueError:
            return None, "Invalid ISO-8601 recorded_at timestamp"

        return (
            ClinicalRecord(
                record_id=record_id,
                department=department,
                event_type=event_type,
                turnaround_minutes=tat,
                is_abnormal=bool(row.get("is_abnormal", False)),
                recorded_at=recorded_at,
            ),
            None,
        )

    def compute_department_kpis(self) -> list[dict[str, Any]]:
        grouped: dict[str, list[ClinicalRecord]] = {}
        for rec in self.records.values():
            grouped.setdefault(rec.department, []).append(rec)

        kpis: list[dict[str, Any]] = []
        for dept, items in sorted(grouped.items()):
            total = len(items)
            avg_tat = round(sum(i.turnaround_minutes for i in items) / total, 2)
            abnormal_count = sum(1 for i in items if i.is_abnormal)
            abnormal_rate = round((abnormal_count / total) * 100, 2)
            kpis.append(
                {
                    "department": dept,
                    "total_events": total,
                    "avg_turnaround_minutes": avg_tat,
                    "abnormal_count": abnormal_count,
                    "abnormal_rate_pct": abnormal_rate,
                }
            )
        return kpis