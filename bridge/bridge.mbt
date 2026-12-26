///|
#export_name("audit_json")
pub fn run(rooms : String, labels : String) -> String {
  @layercheck.audit_json(rooms, labels)
}
