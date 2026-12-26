///|
/// Use the public in-memory route as a cross-check for the CSV path.
/// A rotated starting vertex forces both the lower and upper bounds to move.
test "validated CSV and raw geometry agree at corners, overlaps and shared walls" {
  let data = vertex_header.join(",") +
    "\nS,1,1,8,8\nS,1,2,0,8\nS,1,3,0,0\nS,1,4,8,0" +
    "\nS,2,1,6,0\nS,2,2,12,0\nS,2,3,12,8\nS,2,4,6,8"
  let labels = label_header.join(",") +
    "\na,S,1,1,1\nb,S,2,7,1\nc,S,1,6,1\nd,S,1,11,1\ne,S,2,13,1"
  guard prepare(read_rooms(data)) is Some(plan) else { fail("valid rooms") }
  let report = audit_csv(data, labels)
  assert_true(report == plan.audit(read_labels(labels)))
  assert_true(
    report.decisions.map(d => d.finding) ==
    [
      Matched,
      Overlap(["1", "2"]),
      Boundary(["1", "2"]),
      Misplaced("2"),
      Outside,
    ],
  )
  assert_true(report.review_count() == 5)
}

///|
test "both endpoints of a nonadjacent edge touching the other edge invalidate the ring" {
  assert_true(crosses((3, 0), (4, 6), (0, 0), (8, 0)))
  assert_true(crosses((4, 6), (3, 0), (0, 0), (8, 0)))
  assert_false(simple([(3, 0), (4, 6), (0, 0), (8, 0), (6, -3)]))
}

///|
test "CSV rejects invalid rings without leaking a partial audit" {
  let labels = label_header.join(",")
  let h = vertex_header.join(",")
  for
    data in [
      h,
      h + "\nS,1,1,0,0\nS,1,2,5,5\nS,1,3,0,5\nS,1,4,5,0",
      h + "\nS,1,1,0,0\nS,1,2,5,0\nS,1,3,4,0\nS,1,4,4,6",
      h + "\nS,1,1,0,0\nS,1,2,5,0\nS,1,3,0,1000000001",
      h + "\nS,1,1,0,0\nS,1,2,1,0\nS,1,3,0,1\nS,2,1,0,0",
    ] {
    let rejected = try {
      ignore(audit_csv(data, labels))
      false
    } catch {
      BadInput(reason) => reason.contains("rooms:")
    }
    assert_true(rejected)
  }
}

///|
test "identify the source of header, quote and duplicate errors across multiline records" {
  let h = label_header.join(",")
  for
    item in [
      ("wrong", "labels: unexpected header"),
      (h + "\n\"unclosed", "labels: record 2: unclosed quote"),
      (
        h + "\n\"A\n1\",S,1,2,3\n\"A\n1\",S,2,3,4",
        "labels: record 3: repeated label ID on same sheet (first at record 2)",
      ),
    ] {
    let error = try {
      ignore(read_labels(item.0))
      ""
    } catch {
      BadInput(s) => s
    }
    assert_true(error == item.1)
  }
}

///|
test "invalid labels supplied without a CSV are rejected before counting claims" {
  guard prepare(sample()) is Some(plan) else { fail("expected valid plan") }
  let invalid : Array[Label] = [
    { sheet: "F1", id: " ", claim: "001", point: (1, 1), },
    { sheet: "F1", id: "A", claim: "001", point: (-1000000001, 1), },
  ]
  for label in invalid {
    let bad = try {
      ignore(plan.audit([label]))
      false
    } catch {
      _ => true
    }
    assert_true(bad)
  }
}
