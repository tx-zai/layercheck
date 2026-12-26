///|
test "prepared plan is insulated from later edits of shared vertices" {
  let rooms = sample()
  guard prepare(rooms) is Some(plan) else { fail("expected valid plan") }
  rooms[1].vertices[0] = rooms[1].vertices[1]
  assert_true(prepare(rooms) is None)
  assert_true(plan.check("F2", "001", (1, 1)) == Matched)
  assert_true(plan.check("F1", "001", (0, 0)) == Boundary(["001"]))
  assert_true(plan.check("F9", "001", (0, 0)) == Outside)
}

///|
test "reject empty sheet names and whitespace claims" {
  assert_true(
    prepare([{ sheet: " ", id: "1", vertices: sample()[0].vertices, }]) is None,
  )
  assert_true(check(sample(), "F2", "  ", (1, 1)) == InvalidInput)
}
