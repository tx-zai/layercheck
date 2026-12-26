///|
fn grid(n : Int32) -> Array[Outline] {
  Array::makei(n * n, i => {
    let x = i % n * 10 - 100
    let y = i / n * 10 - 100
    {
      sheet: "A",
      id: "R\{i}",
      vertices: [(x, y), (x + 10, y), (x + 10, y + 10), (x, y + 10)],
    }
  })
}

///|
test "four closed corners across a split and a sparse query skip most rooms" {
  guard prepare(grid(32)) is Some(plan) else { fail("grid") }
  guard plan.indexes.get("A") is Some(index) else { fail("index") }
  let mut inspected = 0
  index.visit((63, 63), (_, _) => inspected += 1)
  assert_true(inspected > 0 && inspected <= 32)
  assert_true(plan.check("A", "R528", (63, 63)) == Matched)
  assert_true(
    plan.check("A", "R528", (60, 60)) ==
    Boundary(["R495", "R496", "R527", "R528"]),
  )
  assert_true(plan.check("A", "R528", (60, 61)) == Boundary(["R527", "R528"]))
  assert_true(plan.check("A", "R528", (-101, -100)) == Outside)
}

///|
test "index agrees with exhaustive exact predicates on rectangles and overlapping cutouts" {
  let outlines = grid(13)
  outlines.push({
    sheet: "A",
    id: "cut",
    vertices: [(-90, -90), (20, -90), (20, 10), (2, 10), (2, 20), (-90, 20)],
  })
  outlines.push({
    sheet: "A",
    id: "wide",
    vertices: [
      (-1000000000, -3),
      (1000000000, -3),
      (1000000000, 4),
      (-1000000000, 4),
    ],
  })
  outlines.push({ sheet: "B", id: "wide", vertices: outlines[0].vertices, })
  guard prepare(outlines) is Some(plan) else { fail("prepare") }
  for xi in 0..<49 {
    for yi in 0..<49 {
      let pt = (xi * 3 - 105, yi * 3 - 105)
      let ids : Array[String] = []
      let mut boundary = false
      for o in outlines {
        if o.sheet != "A" {
          continue
        }
        match locate(o.vertices, pt) {
          Out => ()
          In => ids.push(o.id)
          Edge => {
            boundary = true
            ids.push(o.id)
          }
        }
      }
      ids.sort()
      let want : Finding = if boundary {
        Boundary(ids)
      } else {
        match ids {
          [] => Outside
          [a] => if a == "cut" { Matched } else { Misplaced(a) }
          _ => Overlap(ids)
        }
      }
      assert_true(plan.check("A", "cut", pt) == want)
    }
  }
  assert_true(plan.check("A", "wide", (-1000000000, 0)) == Boundary(["wide"]))
}

///|
test "identical boxes keep all candidates when centre ties and inputs are reversed" {
  let ids : Array[String] = []
  let outlines : Array[Outline] = []
  for i in 0..<65 {
    let id = "room-\{64-i}"
    ids.push(id)
    outlines.push({
      sheet: "F",
      id,
      vertices: [
        (999999990, 0),
        (1000000000, 0),
        (1000000000, 5),
        (999999990, 5),
      ],
    })
  }
  ids.sort()
  guard prepare(outlines) is Some(plan) else { fail("prepare") }
  assert_true(plan.check("F", "x", (999999999, 2)) == Overlap(ids))
  assert_true(plan.check("F", "x", (1000000000, 2)) == Boundary(ids))
}
