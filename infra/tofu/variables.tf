# Values that identify the project or the owner live in a local, gitignored terraform.tfvars
# (see terraform.tfvars.example), so the repository stays publishable.

variable "project_id" {
  description = "Google Cloud project ID."
  type        = string
}

variable "region" {
  description = "Region of the addresses and the snapshot schedule."
  type        = string
  default     = "europe-central2"
}

variable "zone" {
  description = "Zone of both VMs (one zone: one private network, no cross-zone traffic)."
  type        = string
  default     = "europe-central2-a"
}

variable "core_enabled" {
  description = "Create the core server (site, API, database, search). Off until shortly before the defense."
  type        = bool
  default     = false
}

variable "core_running" {
  description = "Keep the core server running; false stops it between test rounds (the disk and IPs stay, compute is not billed)."
  type        = bool
  default     = true
}

variable "scraper_running" {
  description = "Keep the scraper node running; false stops it while the core is stopped (the disk and IP stay)."
  type        = bool
  default     = true
}

variable "ssh_user" {
  description = "Admin user created on every VM by the guest agent, with passwordless sudo."
  type        = string
  default     = "ops"
}

variable "ssh_public_key_files" {
  description = "Public SSH key per server (map key = server name), read from these local paths."
  type        = map(string)
}

variable "admin_source_ranges" {
  description = "Addresses allowed to reach SSH directly, in CIDR form (for example the home IP as x.x.x.x/32)."
  type        = list(string)

  validation {
    condition     = alltrue([for r in var.admin_source_ranges : can(cidrhost(r, 0))])
    error_message = "Every entry must be a CIDR range such as 203.0.113.7/32."
  }
}

variable "site_domain" {
  description = "The site's public domain, checked from outside by Cloud Monitoring; empty: no uptime check."
  type        = string
  default     = ""
}

variable "alert_email" {
  description = "Where Cloud Monitoring writes when the site stops answering or its certificate nears expiry; empty: no alerts."
  type        = string
  default     = ""
}
