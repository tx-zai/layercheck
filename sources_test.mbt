///|
test "logical CSV records survive BOM, CRLF, embedded newlines and repeated IDs across sheets" {
  let rooms = "\uFEFFsheet,room,x1_mm,y1_mm,x2_mm,y2_mm\r\n\"A\r\n1\",01,0,0,10,10\r\nB,01,0,0,10,10\r\nB,02,10,0,20,10\r\n"
  let labels = "label_id,sheet,claimed_room,x_mm,y_mm\r\n\"x\nz\",\"A\r\n1\",01,3,3\r\n\"x\nz\",B,01,9,7\r\nx,B,01,11,7\r\n"
  let audit = @layercheck.audit_csv_with_sources(rooms, labels)
  assert_true(audit.report == @layercheck.audit_csv(rooms, labels))
  assert_true(audit.label_record("A\r\n1", "x\nz") == Some(2))
  assert_true(audit.label_record("B", "x\nz") == Some(3))
  assert_true(audit.label_record("B", "x") == Some(4))
  assert_true(audit.label_record("A", "x") == None)
  assert_true(audit.room_records("B", "01") == [3])
  assert_true(audit.room_records("B", "02") == [4])
  assert_true(audit.room_records("B", "1") == [])
  assert_true(audit.report.decisions[2].claim_count == 2)
}

///|
test "interleaved vertices retain input order including an optional closing vertex and unclaimed rooms" {
  let csv = "sheet,room,vertex,x_mm,y_mm\nA,1,3,0,6\nB,1,2,6,0\nA,1,1,0,0\nB,1,1,0,0\nA,1,2,6,0\nA,1,4,0,0\nB,1,3,0,6"
  let audit = @layercheck.audit_csv_with_sources(
    csv, "label_id,sheet,claimed_room,x_mm,y_mm\n",
  )
  assert_true(audit.report.unclaimed.length() == 2)
  let a = audit.room_records("A", "1")
  assert_true(a == [2, 4, 6, 7])
  a[0] = 99
  assert_true(audit.room_records("A", "1") == [2, 4, 6, 7])
  assert_true(audit.room_records("B", "1") == [3, 5, 8])
}

///|
test "report reordering cannot renumber labels or swap pairs" {
  let rooms = "sheet,room,x1_mm,y1_mm,x2_mm,y2_mm\nF,01,0,0,4,3\nF,02,4,0,8,3"
  let labels = "label_id,sheet,claimed_room,x_mm,y_mm\nY,F,02,1,1\nX,F,01,6,2"
  let audit = @layercheck.audit_csv_with_sources(rooms, labels)
  audit.report.decisions.sort_by_key(d => d.label.id)
  let swap = audit.report.possible_swaps()[0]
  assert_true(audit.label_record(swap.sheet, swap.first_label) == Some(3))
  assert_true(audit.label_record(swap.sheet, swap.second_label) == Some(2))
}
