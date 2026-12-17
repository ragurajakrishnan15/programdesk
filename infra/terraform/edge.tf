# CloudFront in front of the API. The website itself is served by Vercel, which
# forwards /api/* here (see vercel.json.tftpl and infra/README.md), so the browser
# sees one origin and needs no CORS. CloudFront supplies HTTPS with its default
# certificate, so no domain or ACM certificate is needed.
#
# CloudFront reaches the load balancer over HTTP inside AWS. The load balancer
# admits only CloudFront's address ranges, and only forwards requests that carry
# the secret origin header below; the prefix list alone would also admit other
# people's CloudFront distributions.

resource "random_password" "origin_verify" {
  length  = 40
  special = false
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer" {
  # Forwards all headers (including Authorization and x-api-key) to the API.
  name = "Managed-AllViewerExceptHostHeader"
}

resource "aws_cloudfront_distribution" "main" {
  enabled     = true
  comment     = "${var.name} API"
  price_class = "PriceClass_100"

  origin {
    origin_id   = "api"
    domain_name = aws_lb.api.dns_name

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }

    custom_header {
      name  = "X-Origin-Verify"
      value = random_password.origin_verify.result
    }
  }

  default_cache_behavior {
    target_origin_id         = "api"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
