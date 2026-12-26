///|
/// A simple, hole-free outline. Coordinates are local integer millimetres.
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
/// A coordinate difference is at most 2e9, so the absolute value of
///  the difference of two products fits into a signed 64-bit integer.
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
    let cross = (bx - ax).to_int64() * (y - ay).to_int64() -
      (by - ay).to_int64() * (x - ax).to_int64()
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
/// Find the rooms that actually contain a label on its own sheet.
///  Supply simple polygons only. Duplicate room identifiers on a sheet
///  are an input error, never a reason to choose the first matching row.
pub fn check(
  outlines : Array[Outline],
  sheet : String,
  claim : String,
  point : (Int32, Int32),
) -> Finding {
  if !in_range(point) || claim == "" || sheet == "" {
    return InvalidInput
  }
  let seen : Map[String, Bool] = Map([])
  let hits : Array[String] = []
  let mut on_edge = false
  for region in outlines {
    if region.sheet != sheet {
      continue
    }
    if region.id == "" ||
      seen.contains(region.id) ||
      region.vertices.length() < 3 {
      return InvalidInput
    }
    seen[region.id] = true
    for v in region.vertices {
      if !in_range(v) {
        return InvalidInput
      }
    }
    match locate(region.vertices, point) {
      Out => ()
      In => hits.push(region.id)
      Edge => {
        on_edge = true
        hits.push(region.id)
      }
    }
  }
  hits.sort()
  if on_edge {
    return Boundary(hits)
  }
  match hits {
    [] => Outside
    [one] => if one == claim { Matched } else { Misplaced(one) }
    _ => Overlap(hits)
  }
}
