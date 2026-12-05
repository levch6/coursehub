# APIs the configuration needs, enabled as code so an empty project comes up without manual steps.
# They stay enabled if this code is removed (other tools of the project may rely on them).
resource "google_project_service" "this" {
  for_each = toset([
    "billingbudgets.googleapis.com",
    "compute.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
  ])

  service            = each.value
  disable_on_destroy = false
}
