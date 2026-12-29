///|
/// A simple, hole-free outline. Coordinates are local integer millimetres.
#derive(ToJson)
pub(all) struct Outline {
  sheet : String
  id : String
  vertices : Array[(Int32, Int32)]
}

///|
/// Boundary and overlap require review, even if the declared ID is present.
#derive(Eq, Debug)
pub(all) enum Finding {
  Matched
  Misplaced(String)
  Outside
  Boundary(Array[String])
  Overlap(Array[String])
  InvalidInput
}

///|
priv enum Relation {
  In
  Out
  Edge
}

///|
/// Differences fit in Int32. The difference of products is at most
/// 8e18 in absolute value, within signed Int64.
fn in_range(p : (Int32, Int32)) -> Bool {
  let (x, y) = p
  x >= -1000000000 && x <= 1000000000 && y >= -1000000000 && y <= 1000000000
}

///|
fn between(z : Int32, a : Int32, b : Int32) -> Bool {
  (a <= z && z <= b) || (b <= z && z <= a)
}

///|
/// Half-open crossings count a vertex only once. Test an exact hit first.
fn locate(ring : Array[(Int32, Int32)], point : (Int32, Int32)) -> Relation {
  let (x, y) = point
  let mut inside = false
  let mut prev = ring[ring.length() - 1]
  for curr in ring {
    let (ax, ay) = prev
    let (bx, by) = curr
    let cross = orient(prev, curr, point)
    if cross == 0L && between(x, ax, bx) && between(y, ay, by) {
      return Edge
    }
    if (ay > y) != (by > y) && (cross > 0L) == (by > ay) {
      inside = !inside
    }
    prev = curr
  }
  if inside {
    In
  } else {
    Out
  }
}

///|
/// One-off check. Use prepare once for larger batches.
pub fn check(
  outlines : Array[Outline],
  sheet : String,
  claim : String,
  point : (Int32, Int32),
) -> Finding {
  match prepare(outlines) {
    Some(plan) => plan.check(sheet, claim, point)
    None => InvalidInput
  }
}

///|
priv struct Region {
  low : (Int32, Int32)
  high : (Int32, Int32)
  vertices : Array[(Int32, Int32)]
  rectangle : Bool
}

///|
/// A snapshot of validated outlines indexed by sheet and room.
struct Plan {
  sheets : Map[String, Map[String, Region]]
  indexes : Map[String, SpatialTree]
}

///|
/// Reject invalid rings and duplicate IDs per sheet. The snapshot owns
/// its vertices so later changes to the input cannot invalidate bounds.
pub fn prepare(outlines : Array[Outline]) -> Plan? {
  let sheets : Map[String, Map[String, Region]] = Map([])
  for outline in outlines {
    if outline.sheet.trim().is_empty() ||
      outline.id.trim().is_empty() ||
      !simple(outline.vertices) {
      return None
    }
    if sheets.get(outline.sheet) is Some(rooms) && rooms.contains(outline.id) {
      return None
    }
    insert_valid_outline(sheets, outline)
  }
  Some(index_sheets(sheets))
}

///|
/// Only call after validation at the input boundary. The CSV importer
/// checks polygon simplicity while the original record IDs are available.
fn insert_valid_outline(
  sheets : Map[String, Map[String, Region]],
  outline : Outline,
) -> Unit {
  let rooms = sheets.get_or_init(outline.sheet, () => Map([]))
  let (x, y) = outline.vertices[0]
  let mut left = x
  let mut right = x
  let mut bottom = y
  let mut top = y
  for p in outline.vertices {
    if p.0 < left {
      left = p.0
    }
    if p.0 > right {
      right = p.0
    }
    if p.1 < bottom {
      bottom = p.1
    }
    if p.1 > top {
      top = p.1
    }
  }
  rooms[outline.id] = {
    low: (left, bottom),
    high: (right, top),
    vertices: outline.vertices.copy(),
    rectangle: axis_rectangle(outline.vertices),
  }
}

///|
/// A simple four-corner ring with every edge on an axis fills its box.
/// Do not assume this of trapezoids, diamonds or concave polygons.
fn axis_rectangle(v : Array[(Int32, Int32)]) -> Bool {
  if v.length() != 4 {
    return false
  }
  let (a, b, c, d) = (v[0], v[1], v[2], v[3])
  (a.0 == b.0 && b.1 == c.1 && c.0 == d.0 && d.1 == a.1) ||
  (a.1 == b.1 && b.0 == c.0 && c.1 == d.1 && d.0 == a.0)
}

///|
fn Region::locate_inside_box(self : Region, p : (Int32, Int32)) -> Relation {
  if !self.rectangle {
    return locate(self.vertices, p)
  }
  if p.0 == self.low.0 ||
    p.0 == self.high.0 ||
    p.1 == self.low.1 ||
    p.1 == self.high.1 {
    Edge
  } else {
    In
  }
}

///|
/// Return every touching room on a boundary, including interiors of
/// overlapping rooms. Lookups never cross sheet boundaries.
pub fn Plan::check(
  self : Plan,
  sheet : String,
  claim : String,
  point : (Int32, Int32),
) -> Finding {
  if !in_range(point) || claim.trim().is_empty() || sheet.trim().is_empty() {
    return InvalidInput
  }
  guard self.indexes.get(sheet) is Some(tree) else { return Outside }
  let hits : Array[String] = []
  let mut on_edge = false
  tree.visit(point, (id, region) => {
    if inside_box(region.low, region.high, point) {
      match region.locate_inside_box(point) {
        Out => ()
        In => hits.push(id)
        Edge => {
          on_edge = true
          hits.push(id)
        }
      }
    }
  })
  if hits.length() > 1 {
    hits.sort()
  }
  if on_edge {
    return Boundary(hits)
  }
  match hits {
    [] => Outside
    [one] => if one == claim { Matched } else { Misplaced(one) }
    _ => Overlap(hits)
  }
}
