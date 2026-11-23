output "external_ips" {
  description = "Static external IP of each server (for ~/.ssh/config and DNS)."
  value       = { for name, address in google_compute_address.server : name => address.address }
}

output "internal_ips" {
  description = "Private IP of each server (REDIS_PUBLISH on the core, REDIS_URL on the scraper)."
  value       = { for name, vm in google_compute_instance.server : name => vm.network_interface[0].network_ip }
}
