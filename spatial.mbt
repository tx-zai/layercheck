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
/// Partition on the midpoint of the longer axis, without sorting or
/// allocating two copies of each level. For very biased partitions use
/// a count split to bound depth even for concentric or skewed geometry.
/// Doubled centres and sums of endpoints fit in Int32 at +/- 10^9 mm.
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
  let horizontal = x1 - x0 >= y1 - y0
  let pivot = if horizontal { x0 + x1 } else { y0 + y1 }
  let mut mid = 0
  for i in 0..<n {
    let r = entries[i].1
    let centre = if horizontal {
      r.low.0 + r.high.0
    } else {
      r.low.1 + r.high.1
    }
    if centre < pivot {
      if mid != i {
        let tmp = entries[mid]
        entries[mid] = entries[i]
        entries[i] = tmp
      }
      mid += 1
    }
  }
  if mid < n / 4 || n - mid < n / 4 {
    mid = n / 2
  }
  let right = Array::makei(n - mid, i => entries[mid + i])
  while entries.length() > mid {
    ignore(entries.pop())
  }
  Branch((x0, y0), (x1, y1), spatial_tree(entries), spatial_tree(right))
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
