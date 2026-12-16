import json
from datetime import datetime
from pathlib import Path
from typing import Any

from services.database import connect


def splits_needs_sync(activity_id: int, db_path: Path | None = None) -> bool:
    """Restituisce True se gli split dell'attività non sono ancora stati sincronizzati con successo."""
    with connect(db_path) as connection:
        row = connection.execute(
            "SELECT status FROM activity_splits WHERE activity_id = ?",
            (activity_id,),
        ).fetchone()
    return row is None or row["status"] == "failed"


def save_activity_splits(
    activity_id: int,
    laps: list[dict[str, Any]],
    status: str,
    error_message: str | None = None,
    db_path: Path | None = None,
) -> None:
    """Salva o aggiorna gli split per lap di un'attività."""
    with connect(db_path) as connection:
        connection.execute(
            """
            INSERT INTO activity_splits (
                activity_id, status, laps_data, lap_count, error_message, synced_at
            ) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (activity_id) DO UPDATE SET
                status = excluded.status,
                laps_data = excluded.laps_data,
                lap_count = excluded.lap_count,
                error_message = excluded.error_message,
                synced_at = excluded.synced_at
            """,
            (
                activity_id,
                status,
                json.dumps(laps, ensure_ascii=False, separators=(",", ":")),
                len(laps),
                error_message,
                datetime.now().isoformat(timespec="seconds"),
            ),
        )


def get_activity_splits(activity_id: int, db_path: Path | None = None) -> dict[str, Any]:
    """Restituisce gli split salvati per l'attività richiesta o lo stato pending."""
    with connect(db_path) as connection:
        activity = connection.execute(
            "SELECT activity_id FROM activities WHERE activity_id = ?",
            (activity_id,),
        ).fetchone()
        if activity is None:
            raise LookupError(f"Attività {activity_id} non trovata.")
        row = connection.execute(
            """
            SELECT activity_id, status, laps_data, lap_count, error_message
            FROM activity_splits
            WHERE activity_id = ?
            """,
            (activity_id,),
        ).fetchone()

    if row is None:
        return {
            "activityId": activity_id,
            "status": "pending",
            "laps": [],
            "lapCount": 0,
            "errorMessage": None,
        }
    return {
        "activityId": int(row["activity_id"]),
        "status": row["status"],
        "laps": json.loads(row["laps_data"]),
        "lapCount": int(row["lap_count"]),
        "errorMessage": row["error_message"],
    }
