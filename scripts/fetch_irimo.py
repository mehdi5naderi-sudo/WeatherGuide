#!/usr/bin/env python3
"""Fetch the latest Tehran-province observations from the unofficial IRIMO MCP parser.

The source is read-only. This script stores the full wx_weather response for every
station returned by wx_province('تهران'); it does not invent or interpolate values.
"""
from __future__ import annotations

import asyncio
import json
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from iran_weather_mcp.weather import wx_province, wx_weather

OUT = Path("data/irimo-visibility.json")
TEHRAN = ZoneInfo("Asia/Tehran")


async def main() -> None:
    fetched = datetime.now(TEHRAN)
    result: dict = {
        "source": "IRIMO",
        "source_url": "https://www.irimo.ir/far/index.php",
        "parser_project": "https://github.com/sepehr071/iran-weather-mcp",
        "fetched_at": fetched.isoformat(),
        "fetched_at_tehran": fetched.strftime("%Y-%m-%d %H:%M:%S %Z"),
        "province": "تهران",
        "stations": [],
        "station_count": 0,
        "success_count": 0,
        "error_count": 0,
        "note": "مقادیر فقط همان چیزی هستند که صفحه رسمی ایستگاه در زمان دریافت نشان داده است.",
    }

    province = await wx_province("تهران")
    stations = province.get("stations", [])
    result["province_source"] = province
    result["station_count"] = len(stations)

    semaphore = asyncio.Semaphore(2)

    async def read_station(station: dict) -> dict:
        item = {"id": station.get("id"), "name": station.get("name"), "province_observation": station}
        try:
            async with semaphore:
                weather = await wx_weather(str(station["id"]))
            item["weather"] = weather
            current = weather.get("current") or {}
            item["visibility_m"] = current.get("visibility_m")
            item["visibility_over"] = current.get("visibility_over")
            item["observed_at"] = current.get("observed_at")
            item["updated"] = current.get("updated")
            item["error"] = None
        except Exception as exc:  # retain successful stations even if one page fails
            item["weather"] = None
            item["visibility_m"] = None
            item["error"] = f"{type(exc).__name__}: {exc}"
        return item

    result["stations"] = await asyncio.gather(*(read_station(s) for s in stations))
    result["success_count"] = sum(1 for s in result["stations"] if s.get("weather"))
    result["error_count"] = sum(1 for s in result["stations"] if s.get("error"))
    result["visibility_count"] = sum(
        1 for s in result["stations"]
        if (s.get("visibility_m") is not None or s.get("visibility_over"))
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"IRIMO Tehran: {result['station_count']} stations; "
        f"{result['success_count']} read; {result['visibility_count']} with visibility; "
        f"{result['error_count']} errors"
    )
    if not stations:
        raise RuntimeError("IRIMO returned no Tehran-province stations; refusing to publish an empty snapshot.")


if __name__ == "__main__":
    asyncio.run(main())
