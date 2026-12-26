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
