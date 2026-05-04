output "domain_name" {
  description = "CloudFront distribution domain name (e.g. xxxx.cloudfront.net)"
  value       = aws_cloudfront_distribution.assets.domain_name
}

output "distribution_id" {
  value = aws_cloudfront_distribution.assets.id
}
