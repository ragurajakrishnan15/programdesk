variable "region" {
  description = "AWS region for every resource."
  type        = string
  default     = "us-east-1"
}

variable "name" {
  description = "Name prefix for resources."
  type        = string
  default     = "programdesk"
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.40.0.0/16"
}

variable "api_image_tag" {
  description = "Tag of the API image in the ECR repository to run. No default: pass the git SHA, e.g. -var api_image_tag=$(git rev-parse --short HEAD)."
  type        = string
}

variable "api_desired_count" {
  description = "Number of API tasks. Keep at 1 while a new migration rolls out (migrations run on start)."
  type        = number
  default     = 1
}

variable "api_cpu" {
  description = "Fargate CPU units for the API task."
  type        = number
  default     = 256
}

variable "api_memory" {
  description = "Fargate memory (MiB) for the API task."
  type        = number
  default     = 512
}

variable "db_instance_class" {
  description = "RDS instance class."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage" {
  description = "RDS storage in GiB."
  type        = number
  default     = 20
}

variable "oidc_issuer" {
  description = "OIDC issuer URL the API trusts (the iss claim). Empty disables bearer tokens."
  type        = string
  default     = ""
}

variable "oidc_jwks_url" {
  description = "JWKS URL for the issuer. Empty means <issuer>/jwks."
  type        = string
  default     = ""
}

variable "oidc_audience" {
  description = "Expected aud claim."
  type        = string
  default     = "programdesk-api"
}

variable "allow_demo_api_keys" {
  description = "Enable the README demo API keys (PD_ALLOW_API_KEYS=1): the one-click demo identities. Off by default; the owner turned it on for the 1-2 month public demo (docs/DEPLOY_PLAN.md)."
  type        = bool
  default     = false
}

variable "budget_email" {
  description = "Email address for the monthly cost alarm. Required, so the alarm cannot be forgotten."
  type        = string

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+$", var.budget_email))
    error_message = "budget_email must be an email address."
  }
}

variable "budget_limit_usd" {
  description = "Monthly cost alarm threshold in USD, measured before credits are applied."
  type        = number
  default     = 40
}

variable "github_repository" {
  description = "GitHub repository (owner/name) whose deploy workflow may assume the deploy role."
  type        = string
  default     = "ragurajakrishnan15/programdesk"
}

variable "github_oidc_subject_prefix" {
  description = "GitHub's immutable OIDC subject prefix for the repository, with owner and repository IDs. Read it with: gh api repos/OWNER/REPO/actions/oidc/customization/sub"
  type        = string
  default     = "repo:ragurajakrishnan15@105536942/programdesk@1499869001"
}

variable "github_environment" {
  description = "GitHub Actions environment the deploy workflow runs in. Protect it with a required reviewer."
  type        = string
  default     = "aws-demo"
}

variable "db_deletion_protection" {
  description = "Protects the database from deletion. Set to false only to tear the demo down (infra/README.md)."
  type        = bool
  default     = true
}
