variable "environment" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "private_subnet_ids" {
  type = list(string)
}

variable "ecs_security_group_id" {
  type        = string
  description = "ECS task security group — allowed inbound to Redis on 6379"
}

variable "node_type" {
  type    = string
  default = "cache.t3.micro"
}
