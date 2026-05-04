output "rds_endpoint" {
  description = "RDS instance endpoint — use this as the host in DATABASE_URL (Vercel env var)"
  value       = module.rds.endpoint
  sensitive   = false
}

output "rds_port" {
  description = "RDS instance port"
  value       = module.rds.port
}

output "elasticache_endpoint" {
  description = "ElastiCache primary endpoint — use as REDIS_URL host for the Python service"
  value       = module.elasticache.primary_endpoint
}

output "alb_dns_name" {
  description = "ALB DNS name — ai.scorelab.com routes here; use to verify Python service health"
  value       = module.alb.dns_name
}

output "ecr_repository_url" {
  description = "ECR repository URL — add as ECR_REGISTRY GitHub Actions secret after first apply"
  value       = module.ecr.repository_url
}

output "cloudfront_domain_name" {
  description = "CloudFront distribution domain name (e.g. xxxx.cloudfront.net)"
  value       = module.cloudfront.domain_name
}

output "route53_nameservers" {
  description = "Route 53 nameservers — update these at your domain registrar (Issue #27)"
  value       = module.route53.name_servers
}

output "vpc_id" {
  description = "VPC ID"
  value       = module.vpc.vpc_id
}
