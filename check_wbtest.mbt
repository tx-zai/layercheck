///|
fn sample() -> Array[Outline] {
  let left = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
  let right = [(4000, 0), (4000, 3000), (8000, 3000), (8000, 0)]
  [
    { sheet: "F1", id: "002", vertices: right, },
    { sheet: "F2", id: "001", vertices: left, },
    { sheet: "F1", id: "001", vertices: left, },
  ]
}

///|
test "all IDs exist, but two labels have been swapped" {
  let rooms = sample()
  assert_true(check(rooms, "F1", "001", (6000, 1500)) == Misplaced("002"))
  assert_true(check(rooms, "F1", "002", (2000, 1500)) == Misplaced("001"))
}

///|
test "shared wall is never silently assigned" {
  let rooms = sample()
  assert_true(
    check(rooms, "F1", "001", (4000, 1500)) == Boundary(["001", "002"]),
  )
  assert_true(check(rooms, "F1", "001", (4000, 0)) == Boundary(["001", "002"]))
  assert_true(check(rooms, "F1", "001", (3999, 1500)) == Matched)
  assert_true(check(rooms, "F1", "001", (4001, 1500)) == Misplaced("002"))
}

///|
test "isolate floors and preserve leading zeroes" {
  let rooms = sample()
  assert_true(check(rooms, "F2", "001", (2000, 1500)) == Matched)
  assert_true(check(rooms, "F2", "1", (2000, 1500)) == Misplaced("001"))
  assert_true(check(rooms, "F1", "002", (9200, 1000)) == Outside)
}

///|
test "concave cutout and repeated closing vertex" {
  let rooms : Array[Outline] = [
    {
      sheet: "X",
      id: "A",
      vertices: [(0, 0), (0, 9), (6, 9), (6, 6), (10, 6), (10, 0), (0, 0)],
    },
  ]
  assert_true(check(rooms, "X", "A", (9, 8)) == Outside)
  assert_true(check(rooms, "X", "A", (5, 8)) == Matched)
  assert_true(check(rooms, "X", "A", (5, 6)) == Matched)
  assert_true(check(rooms, "X", "A", (6, 6)) == Boundary(["A"]))
}

///|
test "overlapping and duplicate rooms are distinct errors" {
  let rooms = sample()
  rooms.push({
    sheet: "F1",
    id: "000",
    vertices: [(100, 100), (3900, 100), (2000, 2800)],
  })
  assert_true(
    check(rooms, "F1", "001", (2000, 1500)) == Overlap(["000", "001"]),
  )
  rooms.push(rooms[0])
  assert_true(check(rooms, "F1", "001", (2000, 1500)) == InvalidInput)
}

///|
test "bound coordinates before computing products" {
  let t = 1000000000
  let rooms : Array[Outline] = [
    { sheet: "B", id: "1", vertices: [(-t, -t), (t, -t), (t, t), (-t, t)], },
  ]
  assert_true(check(rooms, "B", "1", (0, 0)) == Matched)
  assert_true(check(rooms, "B", "1", (t + 1, 0)) == InvalidInput)
  assert_true(check(rooms, "B", "1", (-t, -t)) == Boundary(["1"]))
}
