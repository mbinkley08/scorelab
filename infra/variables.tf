variable "environment" {
  description = "Deployment environment (staging or production)"
  type        = string

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production"
  }
}

variable "aws_region" {
  description = "AWS region for all resources"
  type        = string
  default     = "us-east-2"
}

variable "domain_name" {
  description = "Root domain name (e.g. scorelab.com)"
  type        = string
  default     = "scorelab.com"
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "rds_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.t3.small"
}

variable "rds_multi_az" {
  description = "Enable Multi-AZ for RDS (true in production)"
  type        = bool
  default     = false
}

variable "db_publicly_accessible" {
  description = <<-EOT
    Allow RDS to be reached from the public internet.
    Required in Phase 0 because Vercel serverless functions run outside the VPC.
    Set to false when Issue #28 (PgBouncer via NLB) is implemented before launch.
  EOT
  type        = bool
  default     = true
}

variable "elasticache_node_type" {
  description = "ElastiCache node type"
  type        = string
  default     = "cache.t3.micro"
}

variable "ecs_cpu" {
  description = "ECS task CPU units (256, 512, 1024, 2048, 4096)"
  type        = number
  default     = 512
}

variable "ecs_memory" {
  description = "ECS task memory in MB"
  type        = number
  default     = 1024
}

variable "ecs_desired_count" {
  description = "Desired number of running ECS tasks"
  type        = number
  default     = 1
}
