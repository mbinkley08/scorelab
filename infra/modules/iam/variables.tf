variable "environment" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "aws_account_id" {
  type = string
}

variable "app_secret_arns" {
  type        = map(string)
  description = "Map of secret name → ARN — grants the task execution role GetSecretValue for these"
}
