output "zone_id" {
  value = aws_route53_zone.main.zone_id
}

output "name_servers" {
  description = "Route 53 nameservers — update these at your domain registrar (see Issue #27)"
  value       = aws_route53_zone.main.name_servers
}
