output "external_ips" {
  description = "Static external IP of each server (for ~/.ssh/config and DNS)."
  value       = { for name, address in google_compute_address.server : name => address.address }
}

output "internal_ips" {
  description = "Private IP of each server (REDIS_PUBLISH on the core, REDIS_URL on the scraper)."
  value       = { for name, vm in google_compute_instance.server : name => vm.network_interface[0].network_ip }
}

output "images" {
  description = "The image registry: what the Ansible Vault (registry, reader) and the repository's secrets on GitHub (registry, provider, writer) need."
  value = {
    registry = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
    reader   = google_service_account.images_reader.email
    writer   = google_service_account.images_writer.email
    provider = google_iam_workload_identity_pool_provider.github_main.name
  }
}
