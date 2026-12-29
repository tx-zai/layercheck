///|
fn drawing(entities : String, unit~ : String = "4") -> String {
  "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n" +
  unit +
  "\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n" +
  entities +
  "0\nENDSEC\n0\nEOF\n"
}

///|
let ring_a = "0\nLWPOLYLINE\n8\nROOMS$F1$001\n70\n1\n90\n4\n10\n0\n20\n0\n10\n4.0\n20\n0\n10\n4\n20\n3\n10\n0\n20\n3\n"

///|
fn word(layer : String, claim : String, x : String, y : String) -> String {
  "0\nTEXT\n8\n" + layer + "\n1\n" + claim + "\n10\n" + x + "\n20\n" + y + "\n"
}

///|
fn reject_dxf(input : String) -> Bool {
  try {
    ignore(audit_dxf(input))
    false
  } catch {
    BadInput(_) => true
  }
}

///|
test "exact decimal conversion does not shift a point across a wall" {
  assert_true(scaled_number("-1.23E+2", 1, 1) == -1230)
  assert_true(scaled_number(".0100", 3, 1) == 10)
  assert_true(scaled_number("+00000001e6", 3, 1) == 1000000000)
  for
    value in [
      ".", "NaN", "-1e", " 2", "123.00000001", "0.0001", "1000000001", "-1e40", "1e-99",
    ] {
    let bad = try {
      ignore(scaled_number(value, 0, 1))
      false
    } catch {
      _ => true
    }
    assert_true(bad)
  }
}

///|
test "INSUNITS, BOM, CRLF, group 0 lines and TEXT alignment" {
  let text = drawing(
    ring_a +
    word("LABELS$F1", "001", "99", "99") +
    "5\nA2\n72\n1\n11\n2.5\n21\n1.001\n",
    unit="6",
  )
  let data = load_dxf(
    "\uFEFF" + text.replace_all(old="\n", new="\r\n"),
    ("ROOMS", "ROOM_IDS", "LABELS"),
    "auto",
  )
  let d = data.report.decisions[0]
  assert_true(d.finding == Matched && d.label.point == (2500, 1001))
  assert_true(
    data.labels[("F1", "A2")] == 39 && data.rooms[("F1", "001")] == [15],
  )
  assert_true(data.unit == "m")
}

///|
test "room ID texts are independent of the claims and layer order" {
  let poly = ring_a.replace(old="ROOMS$F1$001", new="墙")
  let anchor = word("基准", "001", "1", "1")
  let observed = word("标注", "002", "1", "1").replace(
    old="TEXT",
    new="MTEXT",
  )
  let text = drawing(anchor + observed + poly + word("NOTES", "x", "0", "0"))
  let r = audit_dxf(text, layers=("墙", "基准", "标注"))
  assert_true(
    r.decisions[0].finding == Misplaced("001") && !r.decisions[0].known_room,
  )
  assert_true(r.unclaimed.length() == 1)
}

///|
test "never assign IDs using an ambiguous, missing or conflicting reference" {
  let a = ring_a.replace(old="ROOMS$F1$001", new="ROOMS")
  let anchor = word("ROOM_IDS", "005", "2", "1")
  for
    entities in [
      a,
      a + a + anchor,
      a + anchor + anchor,
      a + word("ROOM_IDS", "005", "0", "1"),
      ring_a + anchor,
      ring_a + ring_a,
    ] {
    assert_true(reject_dxf(drawing(entities)))
  }
  assert_true(audit_dxf(drawing(ring_a)).unclaimed.length() == 1)
}

///|
test "DXF rejects partial geometry, curvature, unsupported orientation and formatted text" {
  for
    input in [
      ring_a + "42\n1\n",
      ring_a + "42\n.5\n",
      ring_a + "230\n-1\n",
      ring_a + "38\n1\n",
      ring_a.replace(old="70\n1", new="70\n0"),
      ring_a.replace(old="90\n4", new="90\n5"),
      ring_a.replace(old="10\n4.0", new="10\n0.4"),
      ring_a + word("LABELS", "{\\C1;001}", "2", "2"),
      ring_a + "0\nINSERT\n8\nLABELS\n",
      ring_a + word("LABELS", "001", "2", "2") + "72\n1\n",
      ring_a + word("LABELS", "001", "2", "2") + "72\n5\n",
    ] {
    assert_true(reject_dxf(drawing(input)))
  }
  assert_true(reject_dxf(drawing(ring_a).replace(old="0\nEOF\n", new="")))
  assert_true(reject_dxf(drawing(ring_a) + "0\n"))
  assert_true(reject_dxf("AutoCAD Binary DXF\u0000"))
}

///|
test "unitless drawing needs explicit units, unrelated and paper space text ignored" {
  let text = drawing(
    ring_a +
    word("LABELS", "001", "1", "1") +
    "67\n1\n" +
    word("NOTES", "A", "0", "0"),
    unit="0",
  )
  assert_true(reject_dxf(text))
  let r = audit_dxf(text, unit="cm")
  assert_true(r.decisions.is_empty() && r.unclaimed.length() == 1)
  assert_true(reject_dxf(drawing(ring_a, unit="1")))
  assert_true(audit_dxf_json(drawing(ring_a), unit="m").contains("conflicts"))
  assert_true(
    audit_dxf_json(text, layers=("ROOMS", "rOoMs", "L"), unit="mm").contains(
      "distinct",
    ),
  )
}
