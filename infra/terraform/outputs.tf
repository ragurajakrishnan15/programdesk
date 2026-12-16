output "app_url" {
  description = "Public URL for the frontend; the API is at <app_url>/api."
  value       = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "ecr_repository_url" {
  description = "Push the API image (built from backend/Dockerfile.prod) here."
  value       = aws_ecr_repository.api.repository_url
}

output "frontend_bucket" {
  description = "Upload frontend/dist here (built with VITE_API_URL set to an empty string)."
  value       = aws_s3_bucket.frontend.bucket
}

output "cloudfront_distribution_id" {
  description = "Invalidate this after uploading a new frontend build."
  value       = aws_cloudfront_distribution.main.id
}
