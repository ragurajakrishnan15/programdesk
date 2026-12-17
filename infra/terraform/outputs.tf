output "api_url" {
  description = "HTTPS address of the API (CloudFront). The API is at <api_url>/api."
  value       = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "ecr_repository_url" {
  description = "The deploy workflow pushes the API image (backend/Dockerfile.prod) here."
  value       = aws_ecr_repository.api.repository_url
}

output "github_environment_variables" {
  description = "Variables for the aws-demo GitHub environment. Save to a file and run: gh variable set --env aws-demo -f <file>"
  value       = join("\n", [
    "AWS_REGION=${var.region}",
    "AWS_DEPLOY_ROLE_ARN=${aws_iam_role.deploy.arn}",
    "ECR_REPOSITORY_URL=${aws_ecr_repository.api.repository_url}",
    "ECS_CLUSTER=${aws_ecs_cluster.main.name}",
    "ECS_SERVICE=${aws_ecs_service.api.name}",
    "ECS_TASK_FAMILY=${aws_ecs_task_definition.api.family}",
    "API_URL=https://${aws_cloudfront_distribution.main.domain_name}",
  ])
}

output "vercel_json" {
  description = "Contents for frontend/vercel.json: builds the site and forwards /api/* to this API."
  value       = templatefile("${path.module}/vercel.json.tftpl", { api_domain = aws_cloudfront_distribution.main.domain_name })
}
