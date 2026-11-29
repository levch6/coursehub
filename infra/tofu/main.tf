locals {
  # Both servers share one image family and disk type; Ubuntu updates itself in place
  # (unattended-upgrades), so a newer image never recreates a VM (see ignore_changes below).
  image     = "ubuntu-os-cloud/ubuntu-2604-lts-amd64"
  disk_type = "pd-ssd"

  servers = {
    scraper = {
      machine_type = "e2-small"
      disk_gb      = 20
      tags         = ["scraper"]
      enabled      = true
    }
    core = {
      machine_type = "e2-standard-2"
      disk_gb      = 30
      tags         = ["core"]
      enabled      = var.core_enabled
    }
  }

  enabled_servers = { for name, server in local.servers : name => server if server.enabled }

  # Stopped VMs keep their disks and IPs and are not billed for CPU and memory.
  running = {
    core    = var.core_running
    scraper = var.scraper_running
  }

  # Google's range for SSH from the console (Identity-Aware Proxy)
  iap_ssh_range = "35.235.240.0/20"

  # Fixed private IP of the core server: the scraper node reaches Redis there (Ansible uses the
  # same value: coursehub_core_private_ip in infra/ansible/group_vars/all.yml).
  core_private_ip = cidrhost(google_compute_subnetwork.coursehub.ip_cidr_range, 10)
}

# A static external IP per server: it survives VM recreation, so platforms can allow this address
# and the domain keeps pointing at the core server.
resource "google_compute_address" "server" {
  for_each = local.enabled_servers

  name         = "coursehub-${each.key}"
  region       = var.region
  address_type = "EXTERNAL"
  network_tier = "PREMIUM"

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.this]
}

resource "google_compute_address" "core_internal" {
  count = var.core_enabled ? 1 : 0

  name         = "coursehub-core-internal"
  region       = var.region
  address_type = "INTERNAL"
  subnetwork   = google_compute_subnetwork.coursehub.id
  address      = local.core_private_ip
}

resource "google_compute_instance" "server" {
  for_each = local.enabled_servers

  name                      = "coursehub-${each.key}"
  machine_type              = each.value.machine_type
  zone                      = var.zone
  tags                      = each.value.tags
  deletion_protection       = true
  allow_stopping_for_update = true
  desired_status            = local.running[each.key] ? "RUNNING" : "TERMINATED"

  # Disks are encrypted at rest by Google; customer-supplied keys would add key handling for no gain here.
  #trivy:ignore:GCP-0033
  boot_disk {
    auto_delete = true

    initialize_params {
      image = local.image
      size  = each.value.disk_gb
      type  = local.disk_type
    }
  }

  network_interface {
    subnetwork = google_compute_subnetwork.coursehub.id
    network_ip = each.key == "core" ? google_compute_address.core_internal[0].address : null

    # A public IP by design: the core serves the site, the scraper reads the platforms from a
    # stable address; the firewall opens only SSH (admin, IAP) and the web ports on the core.
    #trivy:ignore:GCP-0031
    access_config {
      nat_ip       = google_compute_address.server[each.key].address
      network_tier = "PREMIUM"
    }
  }

  # No service_account block: the VM has no Google Cloud permissions at all.

  # SSH keys from instance metadata instead of OS Login: one admin, a fixed user name (ops@),
  # keys in the macOS keychain; project-wide keys are blocked.
  #trivy:ignore:GCP-0036
  metadata = {
    # The guest agent creates this user with passwordless sudo; only these keys are accepted.
    ssh-keys               = "${var.ssh_user}:${trimspace(file(pathexpand(var.ssh_public_key_files[each.key])))}"
    block-project-ssh-keys = "true"
  }

  shielded_instance_config {
    enable_secure_boot          = true
    enable_vtpm                 = true
    enable_integrity_monitoring = true
  }

  scheduling {
    automatic_restart   = true
    on_host_maintenance = "MIGRATE"
    provisioning_model  = "STANDARD"
  }

  lifecycle {
    ignore_changes = [boot_disk[0].initialize_params[0].image]
  }
}

# Daily crash-consistent snapshots of both boot disks, kept 14 days, stored in the region.
# 01:00 UTC is half an hour after the core's nightly pg_dump (00:30 UTC, compose.prod.yaml),
# so every snapshot carries that night's dump: the copy of the database off the server.
resource "google_compute_resource_policy" "daily_snapshots" {
  name   = "coursehub-daily"
  region = var.region

  depends_on = [google_project_service.this]

  snapshot_schedule_policy {
    schedule {
      daily_schedule {
        days_in_cycle = 1
        start_time    = "01:00"
      }
    }

    retention_policy {
      max_retention_days    = 14
      on_source_disk_delete = "KEEP_AUTO_SNAPSHOTS"
    }

    snapshot_properties {
      storage_locations = [var.region]
    }
  }
}

resource "google_compute_disk_resource_policy_attachment" "daily_snapshots" {
  for_each = local.enabled_servers

  name = google_compute_resource_policy.daily_snapshots.name
  disk = google_compute_instance.server[each.key].name # the boot disk is named after the VM
  zone = var.zone
}
