# Ingress to the CourseHub network is denied by default (implied rule); these open only what
# the two servers need.

resource "google_compute_firewall" "ssh" {
  name          = "coursehub-allow-ssh"
  network       = google_compute_network.coursehub.id
  description   = "SSH from the console (IAP) and the admin's addresses"
  direction     = "INGRESS"
  source_ranges = concat([local.iap_ssh_range], var.admin_source_ranges)
  target_tags   = ["scraper", "core"]

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

# Open to everyone by design: this is the public website.
#trivy:ignore:GCP-0073
resource "google_compute_firewall" "web" {
  name          = "coursehub-allow-web"
  network       = google_compute_network.coursehub.id
  description   = "Caddy on the core server: HTTP for certificates and redirects, HTTPS, HTTP/3"
  direction     = "INGRESS"
  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["core"]

  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }

  allow {
    protocol = "udp"
    ports    = ["443"]
  }
}

resource "google_compute_firewall" "redis_from_scraper" {
  name        = "coursehub-allow-redis-from-scraper"
  network     = google_compute_network.coursehub.id
  description = "BullMQ queues of the core server, for the scraper node only"
  direction   = "INGRESS"
  source_tags = ["scraper"]
  target_tags = ["core"]

  allow {
    protocol = "tcp"
    ports    = ["6379"]
  }
}
