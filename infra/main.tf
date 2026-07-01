terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.53"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.0"
    }
  }

  backend "s3" {
    bucket         = "scorelab-terraform-state"
    key            = "scorelab/terraform.tfstate"
    region         = "us-east-2"
    dynamodb_table = "scorelab-terraform-locks"
    encrypt        = true
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "scorelab"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

data "aws_caller_identity" "current" {}

module "vpc" {
  source      = "./modules/vpc"
  environment = var.environment
  aws_region  = var.aws_region
  vpc_cidr    = var.vpc_cidr
}

module "route53" {
  source      = "./modules/route53"
  domain_name = var.domain_name
}

module "acm" {
  source      = "./modules/acm"
  domain_name = var.domain_name
  zone_id     = module.route53.zone_id
}

module "s3" {
  source      = "./modules/s3"
  environment = var.environment
}

module "cloudfront" {
  source                             = "./modules/cloudfront"
  environment                        = var.environment
  assets_bucket_id                   = module.s3.assets_bucket_id
  assets_bucket_regional_domain_name = module.s3.assets_bucket_regional_domain_name
}

module "secrets" {
  source      = "./modules/secrets"
  environment = var.environment
}

module "iam" {
  source          = "./modules/iam"
  environment     = var.environment
  aws_region      = var.aws_region
  aws_account_id  = data.aws_caller_identity.current.account_id
  app_secret_arns = module.secrets.app_secret_arns
}

module "ecr" {
  source      = "./modules/ecr"
  environment = var.environment
}

module "alb" {
  source            = "./modules/alb"
  environment       = var.environment
  vpc_id            = module.vpc.vpc_id
  public_subnet_ids = module.vpc.public_subnet_ids
  certificate_arn   = module.acm.certificate_arn
}

module "ecs" {
  source                  = "./modules/ecs"
  environment             = var.environment
  aws_region              = var.aws_region
  vpc_id                  = module.vpc.vpc_id
  private_subnet_ids      = module.vpc.private_subnet_ids
  alb_security_group_id   = module.alb.security_group_id
  alb_target_group_arn    = module.alb.target_group_arn
  ecr_repository_url      = module.ecr.repository_url
  task_execution_role_arn = module.iam.task_execution_role_arn
  task_role_arn           = module.iam.task_role_arn
  app_secret_arns         = module.secrets.app_secret_arns
  cpu                     = var.ecs_cpu
  memory                  = var.ecs_memory
  desired_count           = var.ecs_desired_count
}

module "rds" {
  source                 = "./modules/rds"
  environment            = var.environment
  vpc_id                 = module.vpc.vpc_id
  private_subnet_ids     = module.vpc.private_subnet_ids
  instance_class         = var.rds_instance_class
  multi_az               = var.rds_multi_az
  db_publicly_accessible = var.db_publicly_accessible
}

module "elasticache" {
  source                = "./modules/elasticache"
  environment           = var.environment
  vpc_id                = module.vpc.vpc_id
  private_subnet_ids    = module.vpc.private_subnet_ids
  ecs_security_group_id = module.ecs.security_group_id
  node_type             = var.elasticache_node_type
}

# Route 53 routing records — defined in root because they depend on multiple modules

resource "aws_route53_record" "ai" {
  zone_id = module.route53.zone_id
  name    = "ai.${var.domain_name}"
  type    = "A"

  alias {
    name                   = module.alb.dns_name
    zone_id                = module.alb.zone_id
    evaluate_target_health = true
  }
}

# Standard Vercel DNS values for apex and www
resource "aws_route53_record" "apex" {
  zone_id = module.route53.zone_id
  name    = var.domain_name
  type    = "A"
  ttl     = 300
  records = ["76.76.21.21"]
}

resource "aws_route53_record" "www" {
  zone_id = module.route53.zone_id
  name    = "www.${var.domain_name}"
  type    = "CNAME"
  ttl     = 300
  records = ["cname.vercel-dns.com"]
}
