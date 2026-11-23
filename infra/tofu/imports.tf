# The scraper's static IP existed before this code: adopt it instead of creating a new one, so the
# address stays the same (platforms may be asked to allow exactly this IP).
import {
  to = google_compute_address.server["scraper"]
  id = "projects/${var.project_id}/regions/${var.region}/addresses/coursehub-scraper"
}
