locals {
  name = "scorelab-${var.environment}"
}

resource "aws_cloudwatch_log_group" "ai_service" {
  name              = "/ecs/${local.name}-ai-service"
  retention_in_days = 30

  tags = { Name = "${local.name}-ai-service-logs" }
}

resource "aws_security_group" "ecs" {
  name        = "${local.name}-ecs"
  description = "ScoreLab ECS tasks — allows inbound from ALB, outbound to internet and Redis"
  vpc_id      = var.vpc_id

  ingress {
    from_port       = 8000
    to_port         = 8000
    protocol        = "tcp"
    security_groups = [var.alb_security_group_id]
    description     = "FastAPI from ALB"
  }

  egress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "Outbound HTTPS (Anthropic, OpenAI APIs)"
  }

  egress {
    from_port   = 6379
    to_port     = 6379
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "Outbound Redis (ElastiCache — Phase 4 rate limiting)"
  }

  tags = { Name = "${local.name}-ecs-sg" }
}

resource "aws_ecs_cluster" "main" {
  name = "${local.name}-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }

  tags = { Name = "${local.name}-cluster" }
}

resource "aws_ecs_cluster_capacity_providers" "main" {
  cluster_name       = aws_ecs_cluster.main.name
  capacity_providers = ["FARGATE"]

  default_capacity_provider_strategy {
    capacity_provider = "FARGATE"
    weight            = 1
  }
}

resource "aws_ecs_task_definition" "ai_service" {
  family                   = "${local.name}-ai-service"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.cpu
  memory                   = var.memory
  execution_role_arn       = var.task_execution_role_arn
  task_role_arn            = var.task_role_arn

  container_definitions = jsonencode([
    {
      name  = "ai-service"
      image = "${var.ecr_repository_url}:latest"

      portMappings = [
        {
          containerPort = 8000
          protocol      = "tcp"
        }
      ]

      environment = [
        { name = "PORT", value = "8000" },
        { name = "ENVIRONMENT", value = var.environment }
      ]

      secrets = [
        {
          name      = "ANTHROPIC_API_KEY"
          valueFrom = var.app_secret_arns["anthropic_api_key"]
        },
        {
          name      = "OPENAI_API_KEY"
          valueFrom = var.app_secret_arns["openai_api_key"]
        },
        {
          name      = "INTERNAL_API_KEY"
          valueFrom = var.app_secret_arns["internal_api_key"]
        }
      ]

      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.ai_service.name
          "awslogs-region"        = var.aws_region
          "awslogs-stream-prefix" = "ecs"
        }
      }

      healthCheck = {
        command     = ["CMD-SHELL", "curl -f http://localhost:8000/health || exit 1"]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 10
      }

      essential = true
    }
  ])

  tags = { Name = "${local.name}-ai-service-task" }
}

resource "aws_ecs_service" "ai_service" {
  name            = "${local.name}-ai-service"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.ai_service.arn
  desired_count   = var.desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = [aws_security_group.ecs.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = var.alb_target_group_arn
    container_name   = "ai-service"
    container_port   = 8000
  }

  deployment_minimum_healthy_percent = 50
  deployment_maximum_percent         = 200

  lifecycle {
    # Ignore task_definition changes — the CI/CD pipeline owns deployments
    ignore_changes = [task_definition]
  }

  tags = { Name = "${local.name}-ai-service" }
}
