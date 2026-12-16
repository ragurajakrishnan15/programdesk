terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }

  # State stays local until the owner chooses a remote backend (for example S3).
  # Nothing here is applied by the project lead; see infra/README.md.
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
