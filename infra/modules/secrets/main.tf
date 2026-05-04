locals {
  name = "scorelab-${var.environment}"
}

# Secrets are created empty. Set values manually via AWS console or CLI before first deployment.
# aws secretsmanager put-secret-value --secret-id <arn> --secret-string "<value>"

resource "aws_secretsmanager_secret" "anthropic_api_key" {
  name                    = "${local.name}/anthropic-api-key"
  description             = "Anthropic API key for the ScoreLab AI service"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret" "openai_api_key" {
  name                    = "${local.name}/openai-api-key"
  description             = "OpenAI API key for TTS in the ScoreLab AI service"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret" "internal_api_key" {
  name                    = "${local.name}/internal-api-key"
  description             = "Shared secret for Next.js → Python service requests (X-Internal-API-Key header)"
  recovery_window_in_days = 7
}
