locals {
  name    = "scorelab-${var.environment}"
  db_name = "scorelab"
  db_user = "scorelab_app"
}

resource "random_password" "db" {
  length           = 32
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_secretsmanager_secret" "db_credentials" {
  name                    = "${local.name}/rds-credentials"
  description             = "ScoreLab RDS credentials for ${var.environment}"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "db_credentials" {
  secret_id = aws_secretsmanager_secret.db_credentials.id
  secret_string = jsonencode({
    username = local.db_user
    password = random_password.db.result
    dbname   = local.db_name
    port     = 5432
  })
}

resource "aws_db_subnet_group" "main" {
  name       = "${local.name}-rds"
  subnet_ids = var.private_subnet_ids

  tags = { Name = "${local.name}-rds-subnet-group" }
}

resource "aws_db_parameter_group" "main" {
  name   = "${local.name}-pg16"
  family = "postgres16"

  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }

  tags = { Name = "${local.name}-pg16" }
}

resource "aws_security_group" "rds" {
  name        = "${local.name}-rds"
  description = "ScoreLab RDS — allows PostgreSQL access"
  vpc_id      = var.vpc_id

  tags = { Name = "${local.name}-rds-sg" }
}

# Phase 0: Vercel connects from the public internet (see ADR-007 and Issue #28).
# Before launch, this rule is removed and replaced with ingress from the PgBouncer
# security group when Issue #28 (Option B) is implemented.
resource "aws_security_group_rule" "rds_inbound_public" {
  count = var.db_publicly_accessible ? 1 : 0

  type              = "ingress"
  from_port         = 5432
  to_port           = 5432
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
  security_group_id = aws_security_group.rds.id
  description       = "Phase 0: Vercel to RDS (replace with PgBouncer SG rule before launch)"
}

resource "aws_security_group_rule" "rds_egress" {
  type              = "egress"
  from_port         = 0
  to_port           = 0
  protocol          = "-1"
  cidr_blocks       = ["0.0.0.0/0"]
  security_group_id = aws_security_group.rds.id
}

resource "aws_db_instance" "main" {
  identifier = "${local.name}-postgres"

  engine         = "postgres"
  engine_version = "16"
  instance_class = var.instance_class

  db_name  = local.db_name
  username = local.db_user
  password = random_password.db.result

  db_subnet_group_name   = aws_db_subnet_group.main.name
  parameter_group_name   = aws_db_parameter_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]

  publicly_accessible = var.db_publicly_accessible
  multi_az            = var.multi_az

  allocated_storage     = 20
  max_allocated_storage = 100
  storage_type          = "gp3"
  storage_encrypted     = true

  backup_retention_period = 7
  backup_window           = "03:00-04:00"
  maintenance_window      = "sun:04:00-sun:05:00"

  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "${local.name}-final-snapshot"
  copy_tags_to_snapshot     = true

  performance_insights_enabled = true

  tags = { Name = "${local.name}-postgres" }
}

# Update the secret with the actual host after RDS is created
resource "aws_secretsmanager_secret_version" "db_credentials_with_host" {
  secret_id = aws_secretsmanager_secret.db_credentials.id
  secret_string = jsonencode({
    username = local.db_user
    password = random_password.db.result
    host     = aws_db_instance.main.address
    dbname   = local.db_name
    port     = 5432
  })

  depends_on = [aws_db_instance.main]
}
