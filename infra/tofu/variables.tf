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
  description = "Create the core server (site, API, database, search)."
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

variable "billing_account" {
  description = "Billing account ID (XXXXXX-XXXXXX-XXXXXX) for the monthly budget alert; empty: no budget."
  type        = string
  default     = ""
}

variable "project_number" {
  description = "Project number, which the budget's filter names the project by (gcloud projects describe)."
  type        = string
  default     = ""
}

variable "budget_monthly_usd" {
  description = "Monthly budget in US dollars, counted before credits (the trial credit pays the bill today)."
  type        = number
  default     = 100
}

variable "github_repository" {
  description = "The GitHub repository whose CI adds production images."
  type        = string
  default     = "levch6/coursehub"
}

variable "github_repository_id" {
  description = "Its numeric id: gh api repos/<owner>/<name> -q .id"
  type        = string
  default     = "1422754368"
}

variable "github_owner_id" {
  description = "The numeric id of its owner: gh api repos/<owner>/<name> -q .owner.id"
  type        = string
  default     = "181147156"
}

variable "deployers" {
  description = "Who deploys, as IAM members (user:name@example.org): they may read the production images."
  type        = list(string)
  default     = []
}
