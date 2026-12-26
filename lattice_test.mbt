///|
test "L-shaped floor matches a union of rectangles on every lattice point" {
  let vertices = [(0, 0), (10, 0), (10, 6), (6, 6), (6, 9), (0, 9)]
  let reversed = [(0, 9), (6, 9), (6, 6), (10, 6), (10, 0), (0, 0)]
  for ring in [vertices, reversed] {
    let rooms : Array[@layercheck.Outline] = [
      { sheet: "F", id: "A", vertices: ring, },
    ]
    guard @layercheck.prepare(rooms) is Some(plan) else { fail("invalid plan") }
    for x in -2..<13 {
      for y in -2..<12 {
        let closed = x >= 0 &&
          y >= 0 &&
          ((x <= 10 && y <= 6) || (x <= 6 && y <= 9))
        let inside = x > 0 && y > 0 && ((x < 10 && y < 6) || (x < 6 && y < 9))
        let result = plan.check("F", "A", (x, y))
        if inside {
          assert_true(result == Matched)
        } else if closed {
          assert_true(result == Boundary(["A"]))
        } else {
          assert_true(result == Outside)
        }
      }
    }
  }
}

///|
test "translation close to the coordinate limits leaves a triangular room invariant" {
  for s in [-1000000000, 0, 999999990] {
    let polygon : @layercheck.Outline = {
      sheet: "S",
      id: "7",
      vertices: [(s, s), (s + 10, s), (s, s + 10)],
    }
    guard @layercheck.prepare([polygon]) is Some(plan) else {
      fail("invalid plan")
    }
    for x in 0..<11 {
      for y in 0..<11 {
        let verdict = plan.check("S", "7", (x + s, y + s))
        if x + y > 10 {
          assert_true(verdict == Outside)
        } else if x == 0 || y == 0 || x + y == 10 {
          assert_true(verdict == Boundary(["7"]))
        } else {
          assert_true(verdict == Matched)
        }
      }
    }
  }
}
