///|
test "room coverage, missing claims and duplicated text are separate from geometry" {
  guard prepare(sample()) is Some(plan) else { fail("invalid sample") }
  let labels : Array[Label] = [
    { sheet: "F1", id: "L1", claim: "001", point: (1, 1), },
    { sheet: "F1", id: "L2", claim: "001", point: (2, 2), },
    { sheet: "F2", id: "L1", claim: "999", point: (2, 2), },
    { sheet: "F3", id: "L1", claim: "001", point: (2, 2), },
  ]
  let report = plan.audit(labels)
  assert_true(
    report.unclaimed ==
    [{ sheet: "F1", room: "002", }, { sheet: "F2", room: "001", }],
  )
  assert_true(report.decisions[0].finding == Matched)
  assert_true(report.decisions[0].known_room)
  assert_true(report.decisions[0].claim_count == 2)
  assert_true(report.decisions[2].finding == Misplaced("001"))
  assert_false(report.decisions[2].known_room)
  assert_true(report.decisions[3].finding == Outside)
  assert_true(report.review_count() == 4)
}

///|
test "no labels and repeated label identifiers" {
  guard prepare(sample()) is Some(plan) else { fail("invalid sample") }
  let a : Label = { sheet: "F1", id: "L1", claim: "001", point: (0, 0), }
  assert_true(plan.audit([]).unclaimed.length() == 3)
  let rejected = try {
    ignore(plan.audit([a, a]))
    false
  } catch {
    _ => true
  }
  assert_true(rejected)
}
