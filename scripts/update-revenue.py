"""Refresh attributed public revenue observations. Fail closed; keep the last good snapshot."""
import json
import math
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://taopill.ai/"

def collect(html):
    models = []
    for match in re.finditer(r'self\.__next_f\.push\((.*?)\)</script>', html):
        try:
            chunk = json.loads(match[1])[1]
        except (ValueError, IndexError, TypeError):
            continue
        if not isinstance(chunk, str):
            continue
        for line in chunk.splitlines():
            try:
                record = json.loads(line.split(":", 1)[1])
                if isinstance(record, list) and len(record) > 3 and isinstance(record[3], dict):
                    models.append(record[3].get("model", {}))
            except (ValueError, IndexError):
                continue
    table = next(m for m in models if m.get("rows") and "company" in m["rows"][0])
    flow = next(m for m in models if m.get("window", {}).get("to"))
    as_of = flow["window"]["to"]
    datetime.strptime(as_of, "%Y-%m-%d")
    rows = []
    for row in table["rows"]:
        values = [row[k]["v"] for k in ("company", "last30", "total")]
        if any(v is not None and (not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0) for v in values):
            raise ValueError("Invalid revenue value")
        rows.append(dict(netuid=row["netuid"], name=row["name"], companyAnnualized=values[0], buybacksAnnualized=values[1], buybacksCumulative=values[2], estimated=row["slug"] == "saygm"))
    if len(rows) < 10 or len({r["netuid"] for r in rows}) != len(rows):
        raise ValueError("Incomplete or duplicate revenue table")
    return dict(asOf=as_of, checkedAt=datetime.now(timezone.utc).isoformat(), source=SOURCE, rows=rows)

if __name__ == "__main__":
    request = urllib.request.Request(SOURCE, headers={"User-Agent": "ShizzyUnchained-revenue-review/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        snapshot = collect(response.read().decode("utf-8"))
    path = ROOT / "app/data/revenue.json"
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
    if old and snapshot["asOf"] < old["asOf"]:
        raise ValueError("Source regressed; retaining last good snapshot")
    snapshot["previous"] = ({"asOf": old["asOf"], "rows": old["rows"]} if old and snapshot["asOf"] > old["asOf"] else old.get("previous") if old else None)
    archive = ROOT / "public/evidence/revenue"
    archive.mkdir(parents=True, exist_ok=True)
    (archive / (snapshot["asOf"] + ".json")).write_text(json.dumps(snapshot, indent=2) + "\n", encoding="utf-8")
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(snapshot, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)
    print(f"Revenue: {len(snapshot['rows'])} subnets, data through {snapshot['asOf']}. Review and deploy the snapshot.")
