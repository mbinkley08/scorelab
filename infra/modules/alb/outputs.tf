output "dns_name" {
  value = aws_lb.main.dns_name
}

output "zone_id" {
  description = "ALB hosted zone ID — used for Route 53 alias records"
  value       = aws_lb.main.zone_id
}

output "security_group_id" {
  value = aws_security_group.alb.id
}

output "target_group_arn" {
  value = aws_lb_target_group.ai_service.arn
}
