output "endpoint" {
  description = "RDS instance hostname — use in DATABASE_URL Vercel env var"
  value       = aws_db_instance.main.address
}

output "port" {
  value = aws_db_instance.main.port
}

output "db_name" {
  value = aws_db_instance.main.db_name
}

output "security_group_id" {
  value = aws_security_group.rds.id
}

output "credentials_secret_arn" {
  description = "Secrets Manager ARN holding RDS credentials (username, password, host, dbname, port)"
  value       = aws_secretsmanager_secret.db_credentials.arn
}
