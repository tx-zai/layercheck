///|
/// A static bounding volume hierarchy. Each room appears in one leaf,
/// including very large rooms that straddle several partition planes.
priv enum SpatialTree {
  Leaf(Array[(String, Region)])
  Branch((Int32, Int32), (Int32, Int32), SpatialTree, SpatialTree)
}

///|
fn index_sheets(sheets : Map[String, Map[String, Region]]) -> Plan {
  let indexes : Map[String, SpatialTree] = Map([])
  for sheet, rooms in sheets {
    let entries : Array[(String, Region)] = []
    for id, region in rooms {
      entries.push((id, region))
    }
    indexes[sheet] = spatial_tree(entries)
  }
  { sheets, indexes, }
}

///|
/// Split by median centre on the longer axis. Bounds include both
/// endpoints. Sums of coordinates fit in Int32 even at +/- 10^9 mm.
fn spatial_tree(entries : Array[(String, Region)]) -> SpatialTree {
  let n = entries.length()
  if n <= 8 {
    return Leaf(entries)
  }
  let first = entries[0].1
  let mut x0 = first.low.0
  let mut y0 = first.low.1
  let mut x1 = first.high.0
  let mut y1 = first.high.1
  for entry in entries {
    let r = entry.1
    x0 = x0.min(r.low.0)
    y0 = y0.min(r.low.1)
    x1 = x1.max(r.high.0)
    y1 = y1.max(r.high.1)
  }
  if x1 - x0 >= y1 - y0 {
    entries.sort_by_key(e => e.1.low.0 + e.1.high.0)
  } else {
    entries.sort_by_key(e => e.1.low.1 + e.1.high.1)
  }
  let mid = n / 2
  Branch(
    (x0, y0),
    (x1, y1),
    spatial_tree(Array::makei(mid, i => entries[i])),
    spatial_tree(Array::makei(n - mid, i => entries[mid + i])),
  )
}

///|
/// Always traverse *both* children whose boxes may contain the point.
/// A wall shared across a split and overlapping rooms need all matches.
fn SpatialTree::visit(
  self : SpatialTree,
  point : (Int32, Int32),
  f : (String, Region) -> Unit,
) -> Unit {
  match self {
    Leaf(entries) =>
      for entry in entries {
        f(entry.0, entry.1)
      }
    Branch(low, high, left, right) =>
      if inside_box(low, high, point) {
        left.visit(point, f)
        right.visit(point, f)
      }
  }
}
