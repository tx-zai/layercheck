///|
#export_name("audit_json")
pub fn run(rooms : String, labels : String) -> String {
  @layercheck.audit_json(rooms, labels)
}

///|
#export_name("preview_json")
pub fn preview(rooms : String, labels : String) -> String {
  @layercheck.audit_json(rooms, labels, include_outlines=true)
}
