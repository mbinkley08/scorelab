output "app_secret_arns" {
  description = "Map of secret key → ARN for all app secrets injected into ECS tasks"
  value = {
    anthropic_api_key = aws_secretsmanager_secret.anthropic_api_key.arn
    openai_api_key    = aws_secretsmanager_secret.openai_api_key.arn
    internal_api_key  = aws_secretsmanager_secret.internal_api_key.arn
  }
}
