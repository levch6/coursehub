# The project's only network. Google's `default` one, which lets SSH and RDP in from everywhere,
# was deleted; a new project comes with it. Ingress is denied unless a rule in firewall.tf allows
# it. Egress stays open (package mirrors, Docker images, the platforms being read).
resource "google_compute_network" "coursehub" {
  name                    = "coursehub"
  auto_create_subnetworks = false
  routing_mode            = "REGIONAL"

  depends_on = [google_project_service.this]
}

resource "google_compute_subnetwork" "coursehub" {
  name                     = "coursehub-${var.region}"
  region                   = var.region
  network                  = google_compute_network.coursehub.id
  ip_cidr_range            = "10.20.0.0/24"
  private_ip_google_access = true

  # Flow logs for audits and debugging, sampled lightly: the volume stays in the free logging tier.
  log_config {
    aggregation_interval = "INTERVAL_10_MIN"
    flow_sampling        = 0.5
    metadata             = "INCLUDE_ALL_METADATA"
  }
}
