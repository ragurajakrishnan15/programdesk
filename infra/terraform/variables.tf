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
  description = "Enable the README demo API keys (PD_ALLOW_API_KEYS=1). Off by default in AWS."
  type        = bool
  default     = false
}
