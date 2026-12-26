"""Offline comparison on public floor geometry. Never ship or log the source data.

Use the Geofabrik Bremen extract described in docs/verification.md.
OpenStreetMap data © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
"""
from collections import Counter, defaultdict
from pathlib import Path
import csv
import hashlib
import json
import math
import re
import subprocess
import sys
import tempfile

import osmium
import shapely
from shapely.geometry import Point, Polygon

SOURCE_SHA = "f53e7d31150ddb34a6464282ec58422c1dd8f16a7f69f7dee060d44a8fac9b51"


def local(lon, lat):
    # A local planar approximation for a topology test, not surveying.
    mm = 6371000000 * math.pi / 180
    return (round((lon - 8.8) * mm * math.cos(math.radians(53.1))),
            round((lat - 53.1) * mm))


def load(path):
    with path.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != SOURCE_SHA:
            raise ValueError("Expected Geofabrik bremen-260101.osm.pbf")
    ways = (osmium.FileProcessor(str(path)).with_locations()
            .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
            .with_filter(osmium.filter.TagFilter(("indoor", "room"))))
    floors = defaultdict(list)
    counts = Counter()
    for way in ways:
        counts["input"] += 1
        level = way.tags.get("level", "")
        if not re.fullmatch(r"-?[0-9]+", level):
            counts["no_single_integer_level"] += 1
            continue
        if not way.is_closed() or not all(n.location.valid() for n in way.nodes):
            counts["incomplete"] += 1
            continue
        ring = [local(n.lon, n.lat) for n in way.nodes][:-1]
        if len(set(ring)) != len(ring) or len(ring) < 3 or not Polygon(ring).is_valid:
            counts["degenerate_or_invalid"] += 1
            continue
        counts["accepted"] += 1
        floors[level].append((f"R{counts['accepted']}", ring, Polygon(ring)))
    return floors, counts


def reference(p, claim, rooms):
    # Match MoonBit String.compare for our ASCII aliases: length, then value.
    candidates = sorted((key for key, _, poly in rooms if poly.covers(p)),
                        key=lambda key: (len(key), key))
    if any(poly.touches(p) for _, _, poly in rooms):
        status = "boundary"
    elif not candidates:
        status = "outside"
    elif len(candidates) > 1:
        status = "overlap"
    else:
        status = "matched" if claim == candidates[0] else "misplaced"
    return status, candidates


def main(path):
    floors, counts = load(path)
    print("Geometry", dict(counts), "levels", len(floors), "Shapely", shapely.__version__)
    if counts["accepted"] < 1:
        raise ValueError("No valid geometry")
    truth = []
    with tempfile.TemporaryDirectory(prefix="lc-geometry-") as temp:
        polygons = Path(temp) / "rooms.csv"
        labels = Path(temp) / "points.csv"
        with polygons.open("w", newline="", encoding="utf8") as a, labels.open(
            "w", newline="", encoding="utf8"
        ) as b:
            writer, points = csv.writer(a), csv.writer(b)
            writer.writerow(["sheet", "room", "vertex", "x_mm", "y_mm"])
            points.writerow(["label_id", "sheet", "claimed_room", "x_mm", "y_mm"])
            for sheet, rooms in floors.items():
                for i, (claim, ring, poly) in enumerate(rooms):
                    for seq, xy in enumerate(ring, 1):
                        writer.writerow([sheet, claim, seq, *xy])
                    # These probes are synthetic. No original text labels, room
                    # names, map IDs or private building data are required.
                    p = poly.representative_point()
                    xy = (round(p.x), round(p.y))
                    alternate = rooms[(i + 1) % len(rooms)][0] if len(rooms) > 1 else "other"
                    for name, spot in ((claim, xy), (claim, ring[0]), (alternate, xy)):
                        label = "L" + str(len(truth))
                        points.writerow([label, sheet, name, *spot])
                        truth.append((label, sheet, *reference(Point(*spot), name, rooms)))
        proc = subprocess.run(
            ["node", "tools/check.mjs", str(polygons), str(labels)],
            cwd=Path(__file__).resolve().parents[1], capture_output=True, text=True,
            encoding="utf8", check=False,
        )
        if proc.returncode != 1:
            raise RuntimeError(proc.stderr or "The injected cases should require review")
        rows = json.loads(proc.stdout)["decisions"]
    types = Counter()
    for n, (expected, got) in enumerate(zip(truth, rows, strict=True), 2):
        observed = (got["label_id"], got["sheet"], got["status"], got["candidates"])
        if expected != observed or got["source_record"] != n:
            raise ValueError(f"Mismatch at probe record {n}")
        types[got["status"]] += 1
    print("Probes", len(rows), dict(types), "mismatches 0")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
