terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # State stays local: one person applies this for a short demo. It holds the
  # origin-verify secret, so keep terraform.tfstate out of git (.gitignore does).
  # Nothing here is applied by the project lead; the owner applies it (infra/README.md).
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project   = "programdesk"
      ManagedBy = "terraform"
    }
  }
}
