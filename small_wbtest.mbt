///|
test "unquoted slices preserve BOM, empty fields, CRLF and astral Unicode" {
  assert_true(
    parse_csv("\uFEFF楼层,🗺,a,\r\n,\r\nX\n\nY,") ==
    [["楼层", "🗺", "a", ""], ["", ""], ["X"], [""], ["Y", ""]],
  )
  assert_true(parse_csv("\uFEFF").is_empty())
  assert_true(parse_csv("\r") == [[""]])
  assert_true(parse_csv(",") == [["", ""]])
  assert_true(
    parse_csv("x,\"quoted, field\"\r\n,") == [["x", "quoted, field"], ["", ""]],
  )
}

///|
test "rectangle shortcut agrees at sides, vertices and under reversed winding" {
  let a = [(-3, -4), (9, -4), (9, 8), (-3, 8)]
  let b = [(-3, -4), (-3, 8), (9, 8), (9, -4)]
  let c = [(0, -4), (9, 0), (0, 8), (-3, 0)]
  assert_true(axis_rectangle(a) && axis_rectangle(b) && !axis_rectangle(c))
  for ring in [a, b, c] {
    guard prepare([{ sheet: "A", id: "01", vertices: ring, }]) is Some(plan) else {
      fail("ring")
    }
    for x in -4..<11 {
      for y in -5..<10 {
        let expected : Finding = match locate(ring, (x, y)) {
          Edge => Boundary(["01"])
          Out => Outside
          In => Matched
        }
        assert_true(plan.check("A", "01", (x, y)) == expected)
      }
    }
  }
}
