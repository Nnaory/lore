locals {
  # Vertex: the two flash-lite models back each other up (both answered on the global endpoint).
  ai_models_by_provider = {
    google = "gemini-3.5-flash-lite,gemini-3.7-flash,gemini-3.8-flash"
    vertex = "gemini-3.5-flash-lite,gemini-3.1-flash-lite"
  }
  ai_models = local.ai_models_by_provider[var.ai_provider]

  # The animation agent writes code and a failed verification costs a retry (up to 4 calls), so on
  # Vertex it gets the stronger flash model first and the lite one as a backup. Without this
  # setting it would fall back to AI_MODEL (two lite models). Not set for google: unchanged there.
  vertex_animation_params = var.ai_provider == "vertex" ? {
    AI_ANIMATION_MODEL = "gemini-3.5-flash,gemini-3.5-flash-lite"
  } : {}

  # The web container no longer calls Gemini (the AI pipeline lives in the API), so it gets
  # no AI_* settings and no key.
  web_ssm_params = merge(
    {
      API_UPSTREAM = "http://10.20.10.10:8000"
    },
    var.site_address != "" ? { SITE_ADDRESS = var.site_address } : {}
  )

  api_ssm_params = merge(
    {
      AI_PROVIDER           = var.ai_provider
      AI_MODEL              = local.ai_models
      AI_TIMEOUT_MS         = "300000"
      AI_DEADLINE_MS        = "300000"
      GOOGLE_CLOUD_PROJECT  = var.vertex_project
      GOOGLE_CLOUD_LOCATION = var.vertex_location
      PGHOST                = aws_db_instance.db.address
      PGPORT                = tostring(aws_db_instance.db.port)
      PGDATABASE            = aws_db_instance.db.db_name
      PGSSLMODE             = "require"
    },
    local.vertex_animation_params
  )
}

resource "aws_ssm_parameter" "web_env" {
  for_each = local.web_ssm_params

  name      = "/lore/${var.environment}/web/env/${each.key}"
  type      = "String"
  tier      = "Standard"
  value     = each.value
  overwrite = true

  tags = {
    Name      = "${local.name_prefix}-web-env-${lower(each.key)}"
    Component = "web"
  }
}

resource "aws_ssm_parameter" "api_env" {
  for_each = local.api_ssm_params

  name      = "/lore/${var.environment}/api/env/${each.key}"
  type      = "String"
  tier      = "Standard"
  value     = each.value
  overwrite = true

  tags = {
    Name      = "${local.name_prefix}-api-env-${lower(each.key)}"
    Component = "api"
  }
}

# Gemini key for the API. Terraform only creates the parameter with a placeholder
# and never manages the value (ignore_changes), so the real key is not in tfstate.
# Set it once by hand after the first apply (docs/infra/09-runbook.md):
#   aws ssm put-parameter --name /lore/<env>/api/env/GOOGLE_API_KEY \
#     --type SecureString --overwrite --value '<key>'
# The default AWS-managed key (alias/aws/ssm) is used, so no KMS resource or policy
# is needed and there is no extra cost. render-env.sh already reads with decryption.
resource "aws_ssm_parameter" "api_google_api_key" {
  name      = "/lore/${var.environment}/api/env/GOOGLE_API_KEY"
  type      = "SecureString"
  tier      = "Standard"
  value     = "__SET_ME__"
  overwrite = true

  lifecycle {
    ignore_changes = [value]
  }

  tags = {
    Name      = "${local.name_prefix}-api-env-google_api_key"
    Component = "api"
  }
}

# Vertex AI service account key for the API: base64 of the key JSON on ONE line (render-env.sh
# rejects multi-line values; ~3.1 KB fits the 4 KB Standard limit). Same pattern as the key
# above: placeholder here, real value set by hand (docs/infra/09-runbook.md section 3.2b).
resource "aws_ssm_parameter" "api_google_service_account_json_b64" {
  name      = "/lore/${var.environment}/api/env/GOOGLE_SERVICE_ACCOUNT_JSON_B64"
  type      = "SecureString"
  tier      = "Standard"
  value     = "__SET_ME__"
  overwrite = true

  lifecycle {
    ignore_changes = [value]
  }

  tags = {
    Name      = "${local.name_prefix}-api-env-google_service_account_json_b64"
    Component = "api"
  }
}

resource "aws_ssm_parameter" "api_db_secret_arn" {
  name      = "/lore/${var.environment}/api/config/db_secret_arn"
  type      = "String"
  tier      = "Standard"
  value     = aws_db_instance.db.master_user_secret[0].secret_arn
  overwrite = true

  tags = {
    Name      = "${local.name_prefix}-api-config-db-secret-arn"
    Component = "api"
  }
}
