"""Optional independent comparison against Shapely. No production dependency."""
from collections import Counter
import csv
from itertools import product
import json
from pathlib import Path
import subprocess
import tempfile

import shapely
from shapely.geometry import Point, Polygon


def expected(point, claim, rooms):
    hits = sorted(key for key, ring in rooms.items() if ring.covers(point))
    if any(rooms[key].touches(point) for key in hits):
        return ("boundary", hits)
    if not hits:
        return ("outside", hits)
    if len(hits) > 1:
        return ("overlap", hits)
    return ("matched" if hits[0] == claim else "misplaced", hits)


def write_csv(path, header, rows):
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(header)
        writer.writerows(rows)


def main():
    root = Path(__file__).resolve().parents[1]
    # Repetition across sheets is intentional. One sheet also has a cutout.
    plans = {
        "F1": {"001": [(0,0),(14,0),(14,16),(0,16)],
               "002": [(14,0),(28,0),(28,16),(14,16)]},
        "F2": {"001": [(0,0),(14,0),(14,9),(10,9),(10,16),(0,16)],
               "002": [(5,7),(17,19),(29,7),(17,1)]},
        "F3": {"001": [(0,0),(7,15),(25,4)],
               "002": [(27,2),(30,12),(28,18),(13,14)]},
    }
    vertices, labels, truth = [], [], []
    for sheet, outlines in plans.items():
        rings = {name: Polygon(points) for name,points in outlines.items()}
        for name, points in outlines.items():
            if not rings[name].is_valid:
                raise ValueError(sheet + " / " + name)
            for seq,(x,y) in enumerate(points,1):
                vertices.append([sheet,name,seq,x,y])
        for index,(x,y) in enumerate(product(range(-3,33),range(-3,23))):
            claim = "001" if index % 2 else "002"
            ident = f"P{index}"
            labels.append([ident,sheet,claim,x,y])
            truth.append((sheet,ident,*expected(Point(x,y),claim,rings)))
    with tempfile.TemporaryDirectory(prefix="layercheck-reference-") as tmp:
        rooms = Path(tmp) / "rooms.csv"
        points = Path(tmp) / "labels.csv"
        write_csv(rooms,["sheet","room","vertex","x_mm","y_mm"],reversed(vertices))
        write_csv(points,["label_id","sheet","claimed_room","x_mm","y_mm"],labels)
        result = subprocess.run(["node","tools/check.mjs",rooms,points],cwd=root,
                                capture_output=True,text=True,encoding="utf-8")
        if result.returncode != 1:
            raise RuntimeError(result.stderr or f"unexpected exit {result.returncode}")
        actual = json.loads(result.stdout)["decisions"]
    counts = Counter()
    for record,(goal,decision) in enumerate(zip(truth,actual,strict=True),2):
        got = (decision["sheet"],decision["label_id"],decision["status"],decision["candidates"])
        if got != goal or decision["source_record"] != record:
            raise AssertionError(f"record {record}, expected {goal}, got {decision}")
        counts[got[2]] += 1
    if len(counts) != 5:
        raise AssertionError(counts)
    print(f"Shapely {shapely.__version__}, GEOS {shapely.geos_version_string}")
    print(len(actual), "placements agree", dict(sorted(counts.items())))


if __name__ == "__main__":
    main()
