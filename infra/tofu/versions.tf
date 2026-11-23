terraform {
  required_version = "~> 1.13"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.11.0"
    }
  }

  # State lives in a private, versioned GCS bucket. The bucket name and prefix come from a local,
  # gitignored backend.hcl: `tofu init -backend-config=backend.hcl` (see backend.hcl.example).
  backend "gcs" {}
}
