output "repository_url" {
  description = "ECR repository URL — add as ECR_REGISTRY GitHub Actions secret after first apply"
  value       = aws_ecr_repository.ai_service.repository_url
}

output "repository_arn" {
  value = aws_ecr_repository.ai_service.arn
}
