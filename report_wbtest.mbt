///|
test "the JSON wire format distinguishes all five geometric decisions" {
  let rooms = box_header.join(",") + "\nF,01,0,0,8,8\nF,02,6,0,12,8"
  let labels = label_header.join(",") +
    "\na,F,01,1,1\nb,F,02,7,1\nc,F,01,6,1\nd,F,01,11,1\ne,F,02,13,1"
  let output = @json.parse(audit_json(rooms, labels))
  guard output is Object(root) else { fail("expected JSON object") }
  guard root["decisions"] is Array(rows) else { fail("missing decision array") }
  let statuses = ["matched", "overlap", "boundary", "misplaced", "outside"]
  let candidates = [["01"], ["01", "02"], ["01", "02"], ["02"], []]
  assert_true(rows.length() == statuses.length())
  for i, row in rows {
    guard row is Object(d) else { fail("expected decision") }
    assert_true(d["status"] == Json(statuses[i]))
    assert_true(d["candidates"] == Json(candidates[i]))
    assert_true(d["source_record"] == Json(i + 2))
  }
  assert_true(root["review_count"] == Json(5))
}
