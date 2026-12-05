# A monthly budget on the whole project, counted before credits: the trial credit pays the bill
# today, so an alert says that a month is running above the usual (about $85: both VMs, the
# static IPs and the disks), not that money is being charged. Mail goes to the billing admins and
# to the owner's monitoring channel at 90% and 100% of the amount spent, and when the forecast for
# the month passes 100%. Billing budgets belong to the billing account, so its ID and the
# project number live in the local tfvars.
locals {
  budget = var.billing_account != "" && var.project_number != ""
}

# The Budget API needs a quota project with user credentials: only this provider sends one, so
# the other resources are read and written exactly as before.
provider "google" {
  alias                 = "billing"
  project               = var.project_id
  billing_project       = var.project_id
  user_project_override = true
}

resource "google_billing_budget" "monthly" {
  count    = local.budget ? 1 : 0
  provider = google.billing

  billing_account = var.billing_account
  display_name    = "coursehub monthly"

  budget_filter {
    projects               = ["projects/${var.project_number}"]
    credit_types_treatment = "EXCLUDE_ALL_CREDITS"
    calendar_period        = "MONTH"
  }

  amount {
    specified_amount {
      currency_code = "USD"
      units         = tostring(var.budget_monthly_usd)
    }
  }

  threshold_rules {
    threshold_percent = 0.9
  }
  threshold_rules {
    threshold_percent = 1.0
  }
  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "FORECASTED_SPEND"
  }

  all_updates_rule {
    monitoring_notification_channels = local.monitoring ? [google_monitoring_notification_channel.owner[0].id] : []
    disable_default_iam_recipients   = false
  }

  depends_on = [google_project_service.this]
}
