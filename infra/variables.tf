variable "region" {
  description = "AWS region for lore infrastructure."
  type        = string
  default     = "ap-southeast-3"

  validation {
    condition     = contains(["ap-southeast-3"], var.region)
    error_message = "Only ap-southeast-3 is allowed by the IAM and cost guardrail."
  }
}

variable "environment" {
  description = "Deployment environment name."
  type        = string
  default     = "prod"

  validation {
    condition     = contains(["prod"], var.environment)
    error_message = "Only the prod environment is configured."
  }
}

variable "instance_type" {
  description = "EC2 instance type for web, api, and nat."
  type        = string
  default     = "t3.micro"

  validation {
    condition     = contains(["t3.micro"], var.instance_type)
    error_message = "Only t3.micro is allowed by cost guardrails."
  }
}

variable "db_instance_class" {
  description = "RDS PostgreSQL instance class."
  type        = string
  default     = "db.t3.micro"

  validation {
    condition     = contains(["db.t3.micro"], var.db_instance_class)
    error_message = "Only db.t3.micro is allowed by cost guardrails."
  }
}

variable "nat_mode" {
  description = "Egress mode for private app subnet: instance (t3.micro) or gateway."
  type        = string
  default     = "instance"

  validation {
    condition     = contains(["instance", "gateway"], var.nat_mode)
    error_message = "nat_mode must be 'instance' or 'gateway'."
  }
}

variable "protect_data" {
  description = "Enable RDS deletion_protection."
  type        = bool
  default     = true
}

variable "ai_provider" {
  description = "AI backend for the API: google (AI Studio key) or vertex (Vertex AI service account). Switch to vertex only after GOOGLE_SERVICE_ACCOUNT_JSON_B64 is set in SSM (docs/infra/09-runbook.md section 3.2b); changing this default through a PR is the switch."
  type        = string
  default     = "google"

  validation {
    condition     = contains(["google", "vertex"], var.ai_provider)
    error_message = "ai_provider must be google or vertex."
  }
}

variable "vertex_project" {
  description = "GCP project that Vertex AI calls are billed to (used when ai_provider is vertex)."
  type        = string
  default     = "filbert-test"

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9:.-]*$", var.vertex_project))
    error_message = "vertex_project must be a GCP project id (lowercase letters, digits, hyphens)."
  }
}

variable "vertex_location" {
  description = "Vertex AI location. global serves both flash-lite models and was the fastest in testing."
  type        = string
  default     = "global"

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.vertex_location))
    error_message = "vertex_location must be global or a region such as asia-south1."
  }
}

variable "site_address" {
  description = "Optional domain name for Caddy TLS (empty serves HTTP on :80)."
  type        = string
  default     = "lore.voltatile.tech"
}

# Animation feature (spec ai-remotion-animation, design 8.1). CI has no tfvars, so values are
# changed by editing `default` through a PR.

variable "animation_enabled" {
  description = "Turn the animation feature on in the API (SSM ANIMATION_ENABLED)."
  type        = bool
  default     = true
}

variable "animation_verifier_image_tag" {
  description = "ECR tag of the verifier image. Empty means the Lambda is not created yet."
  type        = string
  default     = "sha-1755d37"

  validation {
    condition     = var.animation_verifier_image_tag == "" || can(regex("^sha-[0-9a-f]{7}$", var.animation_verifier_image_tag))
    error_message = "animation_verifier_image_tag must be empty or match sha-xxxxxxx."
  }
}

variable "animation_cors_extra_origins" {
  description = "Extra browser origins allowed to GET animation objects (at most 5)."
  type        = list(string)
  default     = []

  validation {
    condition     = length(var.animation_cors_extra_origins) <= 5
    error_message = "At most 5 extra origins."
  }

  validation {
    condition     = alltrue([for o in var.animation_cors_extra_origins : can(regex("^https?://[^/*]+$", o))])
    error_message = "Each origin must look like https://host (no wildcard, no path)."
  }
}
