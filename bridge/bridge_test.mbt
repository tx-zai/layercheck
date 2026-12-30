///|
test "viewer and CLI export the same audit but only preview carries full geometry" {
  let rooms = "sheet,room,x1_mm,y1_mm,x2_mm,y2_mm\nA,0,0,0,5,5"
  let labels = "label_id,sheet,claimed_room,x_mm,y_mm\nx,A,0,1,1"
  let cli = @bridge.run(rooms, labels)
  let viewer = @bridge.preview(rooms, labels)
  assert_true(cli.contains("\"source_record\":2"))
  assert_true(cli.contains("\"review_count\":0"))
  assert_false(cli.contains("\"outlines\""))
  assert_true(viewer.contains("\"outlines\""))
  assert_true(viewer.contains("\"status\":\"matched\""))
  assert_true(@bridge.run(rooms, "wrong") == @bridge.preview(rooms, "wrong"))
}

///|
test "DXF bridge forwards custom layers, unit override and preview flag" {
  let text = "0\nSECTION\n2\nENTITIES\n" +
    "0\nLWPOLYLINE\n8\nWALLS\n70\n1\n90\n3\n10\n0\n20\n0\n10\n5\n20\n0\n10\n0\n20\n5\n" +
    "0\nTEXT\n8\nIDS\n1\n001\n10\n1\n20\n1\n" +
    "0\nTEXT\n8\nNOTES\n1\n001\n10\n1.5\n20\n1\n0\nENDSEC\n0\nEOF\n"
  let cli = @bridge.dxf(text, "WALLS", "IDS", "NOTES", "cm", false)
  let viewer = @bridge.dxf(text, "WALLS", "IDS", "NOTES", "cm", true)
  for report in [cli, viewer] {
    assert_true(report.contains("\"status\":\"matched\""))
    assert_true(report.contains("\"x_mm\":15"))
  }
  assert_false(cli.contains("\"outlines\""))
  assert_true(viewer.contains("\"outlines\""))
}
