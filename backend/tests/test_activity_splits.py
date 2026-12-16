import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from api.routes import activity_splits_endpoint
from domain.activity_splits import parse_garmin_splits
from domain.sync_normalizers import normalize_activity
from fastapi import HTTPException
from schemas import ActivitySplits
from services.activity_repository import upsert_activities
from services.activity_splits_repository import (
    get_activity_splits,
    save_activity_splits,
    splits_needs_sync,
)
from services.database import initialize_database
from services.sync_service import _sync_latest_activity_splits


SAMPLE_SPLITS = {
    "activityId": 501,
    "lapDTOs": [
        {
            "lapIndex": 2,
            "distance": 1000.0,
            "duration": 395.833,
            "movingDuration": 395.833,
            "averageSpeed": 2.526,
            "averageHR": 150.0,
            "maxHR": 157.0,
            "averageRunCadence": 165.953125,
            "elevationGain": 0.0,
            "elevationLoss": 2.59,
            "intensityType": "ACTIVE",
        },
        {
            "lapIndex": 1,
            "distance": 1000.0,
            "duration": 400.0,
            "movingDuration": 399.0,
            "averageSpeed": None,
            "averageHR": 145.0,
            "maxHR": 159.0,
            "averageRunCadence": 162.578125,
            "elevationGain": 2.78,
            "elevationLoss": 0.0,
            "intensityType": "ACTIVE",
        },
    ],
}


class ActivitySplitsTests(unittest.TestCase):
    def setUp(self):
        """Prepara un database temporaneo con un'attività di corsa."""
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp_dir.name) / "rundat.db"
        initialize_database(self.db_path)
        activity = normalize_activity(
            {
                "activityId": 501,
                "activityName": "Morning run",
                "activityType": "running",
                "startTimeLocal": "2026-08-08T08:00:00",
                "distance": 2000,
                "duration": 795.833,
            }
        )
        upsert_activities([activity], self.db_path)

    def tearDown(self):
        """Rimuove il database temporaneo."""
        self.temp_dir.cleanup()

    def test_splits_are_normalized_sorted_and_compute_pace_fallback(self):
        """Verifica normalizzazione lap, ordinamento per lapIndex e fallback velocità."""
        laps = parse_garmin_splits(SAMPLE_SPLITS)

        self.assertEqual([lap["lapIndex"] for lap in laps], [1, 2])
        self.assertEqual(laps[0]["averageSpeed"], 2.5)
        self.assertEqual(laps[0]["pace"], "6:40")
        self.assertEqual(laps[0]["paceDecimal"], 6.67)
        self.assertEqual(laps[0]["averageHR"], 145.0)
        self.assertEqual(laps[0]["averageCadence"], 162.6)
        self.assertEqual(laps[1]["pace"], "6:36")

    def test_splits_repository_exposes_pending_and_persisted_laps(self):
        """Verifica stato pending, salvataggio e validazione schema."""
        pending = get_activity_splits(501, self.db_path)
        self.assertEqual(pending["status"], "pending")
        self.assertTrue(splits_needs_sync(501, self.db_path))

        laps = parse_garmin_splits(SAMPLE_SPLITS)
        save_activity_splits(501, laps, "success", db_path=self.db_path)
        stored = get_activity_splits(501, self.db_path)

        self.assertEqual(stored["status"], "success")
        self.assertEqual(stored["lapCount"], 2)
        self.assertFalse(splits_needs_sync(501, self.db_path))
        ActivitySplits.model_validate(stored)

    def test_latest_running_splits_are_downloaded_and_persisted(self):
        """Verifica il download e salvataggio degli split dell'ultima corsa."""
        class FakeClient:
            def __init__(self):
                self.requested = []

            def get_activity_splits(self, activity_id):
                self.requested.append(activity_id)
                return SAMPLE_SPLITS

        client = FakeClient()
        _sync_latest_activity_splits(client, "running", self.db_path)

        self.assertEqual(client.requested, ["501"])
        stored = get_activity_splits(501, self.db_path)
        self.assertEqual(stored["status"], "success")
        self.assertEqual(stored["lapCount"], 2)

    def test_failed_splits_sync_records_error_and_allows_retry(self):
        """Verifica il tracciamento dell'errore e la possibilità di ritentare."""
        class FailingClient:
            def get_activity_splits(self, activity_id):
                raise RuntimeError("Garmin timeout")

        _sync_latest_activity_splits(FailingClient(), "running", self.db_path)
        failed = get_activity_splits(501, self.db_path)
        self.assertEqual(failed["status"], "failed")
        self.assertEqual(failed["errorMessage"], "Garmin timeout")
        self.assertTrue(splits_needs_sync(501, self.db_path))

    def test_splits_endpoint_returns_data_or_404(self):
        """Verifica la risposta dell'endpoint /activities/{id}/splits."""
        laps = parse_garmin_splits(SAMPLE_SPLITS)
        save_activity_splits(501, laps, "success", db_path=self.db_path)

        with patch(
            "api.routes.get_activity_splits",
            side_effect=lambda activity_id: get_activity_splits(activity_id, self.db_path),
        ):
            payload = activity_splits_endpoint(501)
            self.assertEqual(payload["lapCount"], 2)
            with self.assertRaises(HTTPException) as context:
                activity_splits_endpoint(999999)
            self.assertEqual(context.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
