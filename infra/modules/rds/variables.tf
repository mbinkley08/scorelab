variable "environment" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "private_subnet_ids" {
  type = list(string)
}

variable "instance_class" {
  type    = string
  default = "db.t3.small"
}

variable "multi_az" {
  type    = bool
  default = false
}

variable "db_publicly_accessible" {
  type    = bool
  default = true
}
