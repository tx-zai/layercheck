///|
/// Exact orientation on bounded integer inputs.
fn orient(a : (Int32, Int32), b : (Int32, Int32), p : (Int32, Int32)) -> Int64 {
  (b.0 - a.0).to_int64() * (p.1 - a.1).to_int64() -
  (b.1 - a.1).to_int64() * (p.0 - a.0).to_int64()
}

///|
fn inside_box(
  a : (Int32, Int32),
  b : (Int32, Int32),
  p : (Int32, Int32),
) -> Bool {
  between(p.0, a.0, b.0) && between(p.1, a.1, b.1)
}

///|
fn crosses(
  a : (Int32, Int32),
  b : (Int32, Int32),
  c : (Int32, Int32),
  d : (Int32, Int32),
) -> Bool {
  let r = orient(a, b, c)
  let s = orient(a, b, d)
  let t = orient(c, d, a)
  let u = orient(c, d, b)
  if (r == 0L && inside_box(a, b, c)) ||
    (s == 0L && inside_box(a, b, d)) ||
    (t == 0L && inside_box(c, d, a)) ||
    (u == 0L && inside_box(c, d, b)) {
    return true
  }
  r != 0L &&
  s != 0L &&
  t != 0L &&
  u != 0L &&
  (r > 0L) != (s > 0L) &&
  (t > 0L) != (u > 0L)
}

///|
/// Accept one optional closing vertex and monotone collinear vertices.
/// Reject spikes, zero-length edges, touching non-neighbours and bow ties.
fn simple(ring : Array[(Int32, Int32)]) -> Bool {
  let mut n = ring.length()
  for p in ring {
    if !in_range(p) {
      return false
    }
  }
  if n > 0 && ring[0] == ring[n - 1] {
    n -= 1
  }
  if n < 3 {
    return false
  }
  for i in 0..<n {
    let a = ring[i]
    let b = ring[(i + 1) % n]
    let c = ring[(i + 2) % n]
    if a == b || (orient(a, b, c) == 0L && !inside_box(a, c, b)) {
      return false
    }
    for j in (i + 2)..<n {
      if i == 0 && j == n - 1 {
        continue
      }
      if crosses(a, b, ring[j], ring[(j + 1) % n]) {
        return false
      }
    }
  }
  true
}

///|
test "degenerate or self-intersecting inputs must not produce a confident assignment" {
  assert_false(simple([]))
  assert_false(simple([(0, 0), (5, 0), (0, 0)]))
  assert_false(simple([(0, 0), (8, 0), (4, 0), (4, 8)]))
  assert_false(simple([(0, 0), (6, 6), (0, 6), (6, 0)]))
  assert_false(simple([(0, 0), (6, 0), (6, 6), (3, 0), (0, 6)]))
  assert_false(simple([(0, 0), (0, 0), (2, 0), (1, 3)]))
  assert_true(simple([(0, 0), (4, 0), (8, 0), (4, 8), (0, 0)]))
  assert_false(simple([(0, 0), (0, 1), (1000000001, 1)]))
}
