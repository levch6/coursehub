# The production images: built once by CI from main, kept here, fetched by a deploy. The registry
# is private, although the code is public: Next.js puts keys of its own into every build of the
# site (the preview mode's), and whoever has them can switch the page cache off.
#
# Nobody holds a lasting key. CI proves who it is with GitHub's signed token and gets an hour's
# pass to add images; a deploy gets an hour's pass to read them, on the admin's machine, and
# hands it to the servers, which have no rights in Google Cloud themselves (main.tf).
resource "google_artifact_registry_repository" "images" {
  repository_id = "coursehub"
  location      = var.region
  format        = "DOCKER"
  description   = "Production images, built by CI from main"

  # the weekly scan of .github/workflows/images.yml does this; Google's is paid per image
  vulnerability_scanning_config {
    enablement_config = "DISABLED"
  }

  # room to go back a few versions; the tags cannot be made immutable here, since that would keep
  # every image forever, so CI's role below has no right to move one
  cleanup_policies {
    id     = "keep-the-newest"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }

  cleanup_policies {
    id     = "drop-the-rest-after-a-week"
    action = "DELETE"
    condition {
      older_than = "7d"
      tag_state  = "ANY"
    }
  }

  depends_on = [google_project_service.this]
}

# --- CI: adds images ---

resource "google_service_account" "images_writer" {
  account_id   = "coursehub-images-writer"
  display_name = "CI: adds production images"

  depends_on = [google_project_service.this]
}

# Google's writer role without tags.update: an image that is there cannot be replaced by another
# one under the same name.
resource "google_project_iam_custom_role" "images_adder" {
  role_id     = "coursehubImagesAdder"
  title       = "CourseHub images: add"
  description = "Push new images and tags, never move an existing tag"
  permissions = [
    "artifactregistry.files.download",
    "artifactregistry.files.upload",
    "artifactregistry.repositories.downloadArtifacts",
    "artifactregistry.repositories.uploadArtifacts",
    "artifactregistry.tags.create",
    "artifactregistry.tags.get",
    "artifactregistry.tags.list",
    "artifactregistry.versions.get",
    "artifactregistry.versions.list",
  ]

  depends_on = [google_project_service.this]
}

resource "google_artifact_registry_repository_iam_member" "writer" {
  repository = google_artifact_registry_repository.images.name
  location   = google_artifact_registry_repository.images.location
  role       = google_project_iam_custom_role.images_adder.id
  member     = google_service_account.images_writer.member
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"

  depends_on = [google_project_service.this]
}

# GitHub signs a token for every job that asks. Only the CI workflow of this repository on a push
# to main gets in: not a pull request, a fork, another branch or another workflow. The numeric ids
# stay with the repository and its owner, a freed name could be taken by somebody else.
resource "google_iam_workload_identity_pool_provider" "github_main" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "coursehub-main"
  display_name                       = "CI on main"

  attribute_mapping = {
    "google.subject"          = "assertion.sub"
    "attribute.repository_id" = "assertion.repository_id"
  }

  attribute_condition = join(" && ", [
    "assertion.repository_id == '${var.github_repository_id}'",
    "assertion.repository_owner_id == '${var.github_owner_id}'",
    "assertion.event_name == 'push'",
    "assertion.ref == 'refs/heads/main'",
    "assertion.workflow_ref == '${var.github_repository}/.github/workflows/ci.yml@refs/heads/main'",
  ])

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "github_is_writer" {
  service_account_id = google_service_account.images_writer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository_id/${var.github_repository_id}"
}

# --- a deploy: reads images ---

resource "google_service_account" "images_reader" {
  account_id   = "coursehub-images-reader"
  display_name = "Deploys: read production images"

  depends_on = [google_project_service.this]
}

resource "google_artifact_registry_repository_iam_member" "reader" {
  repository = google_artifact_registry_repository.images.name
  location   = google_artifact_registry_repository.images.location
  role       = "roles/artifactregistry.reader"
  member     = google_service_account.images_reader.member
}

# who may take the reader's pass (even the project's owner needs this spelled out)
resource "google_service_account_iam_member" "deployer_is_reader" {
  for_each = toset(var.deployers)

  service_account_id = google_service_account.images_reader.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = each.value
}
