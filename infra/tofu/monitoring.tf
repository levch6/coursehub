# Watching the site from outside: what the core cannot report itself because it is the core
# that is down (the worker writes about failed runs, disks and backups, see apps/api/src/ops).
# Free: an uptime check every 5 minutes from several regions is far inside the free allotment
# of executions, and alert policies on uptime metrics are not charged. Disk usage stays with the
# worker and the scraper's heartbeat: Cloud Monitoring would need the Ops Agent and a service
# account with write access to metrics on each VM, which have no service account at all.

locals {
  monitoring = var.site_domain != "" && var.alert_email != ""
}

resource "google_monitoring_notification_channel" "owner" {
  count        = local.monitoring ? 1 : 0
  display_name = "CourseHub owner"
  type         = "email"
  labels = {
    email_address = var.alert_email
  }

  depends_on = [google_project_service.this]
}

# The public health check answers {"status":"ok"} only while PostgreSQL, Redis and
# Elasticsearch all answer the API (infra/caddy/Caddyfile hides which is which).
resource "google_monitoring_uptime_check_config" "site" {
  count        = local.monitoring ? 1 : 0
  display_name = "CourseHub site health"
  period       = "300s"
  timeout      = "10s"

  http_check {
    path           = "/health"
    port           = 443
    use_ssl        = true
    validate_ssl   = true
    request_method = "GET"
    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }

  content_matchers {
    content = "\"status\":\"ok\""
    matcher = "CONTAINS_STRING"
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project_id
      host       = var.site_domain
    }
  }

  depends_on = [google_project_service.this]
}

# More than one checking region failing for 10 minutes: one region alone may be its own
# network trouble, and a deploy restarts the stack for well under that.
resource "google_monitoring_alert_policy" "site_down" {
  count        = local.monitoring ? 1 : 0
  display_name = "CourseHub site does not answer"
  combiner     = "OR"

  conditions {
    display_name = "The health check fails"
    condition_threshold {
      filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.label.check_id=\"${google_monitoring_uptime_check_config.site[0].uptime_check_id}\" AND resource.type=\"uptime_url\""
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "600s"
      aggregations {
        alignment_period     = "1200s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.*"]
      }
      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.owner[0].id]

  documentation {
    mime_type = "text/markdown"
    content   = "https://${var.site_domain}/health does not answer {\"status\":\"ok\"}. On the core: `docker compose -f compose.prod.yaml ps` and `logs api caddy`; the work log in the deploy guide lists recent changes."
  }
}

# Caddy renews the Let's Encrypt certificate a month ahead; two weeks left means renewal failed.
resource "google_monitoring_alert_policy" "certificate" {
  count        = local.monitoring ? 1 : 0
  display_name = "CourseHub certificate expires soon"
  combiner     = "OR"

  conditions {
    display_name = "Less than 14 days left"
    condition_threshold {
      filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/time_until_ssl_cert_expires\" AND metric.label.check_id=\"${google_monitoring_uptime_check_config.site[0].uptime_check_id}\" AND resource.type=\"uptime_url\""
      comparison      = "COMPARISON_LT"
      threshold_value = 14
      duration        = "600s"
      aggregations {
        alignment_period     = "1200s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_MEAN"
        group_by_fields      = ["resource.label.*"]
      }
      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.owner[0].id]

  documentation {
    mime_type = "text/markdown"
    content   = "The certificate of ${var.site_domain} expires in under 14 days: Caddy did not renew it. On the core: `docker compose -f compose.prod.yaml logs caddy`."
  }
}
