from __future__ import annotations

from typing import Any

from domain.activity_metrics import calc_pace_decimal, calculate_pace
from domain.sync_normalizers import clean_value, float_or_none

CADENCE_KEYS = (
    "averageRunCadence",
    "averageRunningCadenceInStepsPerMinute",
    "averageBikingCadenceInRevPerMinute",
    "averageCadence",
    "avgStepFrequency",
)


def parse_garmin_splits(raw_splits: Any) -> list[dict[str, Any]]:
    """Normalize Garmin Connect activity splits payload into lap records."""
    if isinstance(raw_splits, dict):
        raw_laps = raw_splits.get("lapDTOs")
    elif isinstance(raw_splits, list):
        raw_laps = raw_splits
    else:
        return []

    if not isinstance(raw_laps, list):
        return []

    laps: list[dict[str, Any]] = []
    for position, raw_lap in enumerate(raw_laps, start=1):
        if not isinstance(raw_lap, dict):
            continue
        lap_index = _lap_index(raw_lap.get("lapIndex"), position)
        distance = _non_negative_float(raw_lap.get("distance"))
        duration = _non_negative_float(raw_lap.get("duration"))
        if distance is None and duration is None:
            continue

        distance_value = distance or 0.0
        duration_value = duration or 0.0
        moving_duration = _non_negative_float(raw_lap.get("movingDuration"))

        average_speed = _positive_float(raw_lap.get("averageSpeed"))
        if average_speed is None and distance_value > 0 and duration_value > 0:
            average_speed = distance_value / duration_value

        average_cadence = _first_positive_float(raw_lap, CADENCE_KEYS)
        intensity_type = clean_value(raw_lap.get("intensityType"))

        laps.append(
            {
                "lapIndex": lap_index,
                "distance": round(distance_value, 2),
                "duration": round(duration_value, 2),
                "movingDuration": (
                    round(moving_duration, 2) if moving_duration is not None else None
                ),
                "averageSpeed": (
                    round(average_speed, 4) if average_speed is not None else None
                ),
                "pace": calculate_pace(average_speed),
                "paceDecimal": calc_pace_decimal(average_speed),
                "averageHR": _positive_float(raw_lap.get("averageHR")),
                "maxHR": _positive_float(raw_lap.get("maxHR")),
                "averageCadence": (
                    round(average_cadence, 1) if average_cadence is not None else None
                ),
                "elevationGain": float_or_none(raw_lap.get("elevationGain")),
                "elevationLoss": float_or_none(raw_lap.get("elevationLoss")),
                "intensityType": str(intensity_type).strip() if intensity_type else None,
            }
        )

    laps.sort(key=lambda lap: lap["lapIndex"])
    return laps


def _lap_index(value: Any, fallback: int) -> int:
    cleaned = clean_value(value)
    try:
        parsed = int(cleaned)
    except (TypeError, ValueError):
        return fallback
    return parsed if parsed >= 1 else fallback


def _non_negative_float(value: Any) -> float | None:
    number = float_or_none(value)
    return number if number is not None and number >= 0 else None


def _positive_float(value: Any) -> float | None:
    number = float_or_none(value)
    return number if number is not None and number > 0 else None


def _first_positive_float(raw: dict[str, Any], keys: tuple[str, ...]) -> float | None:
    for key in keys:
        number = _positive_float(raw.get(key))
        if number is not None:
            return number
    return None
