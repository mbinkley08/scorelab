# Terraform Module Structure

**Related issues:** #8

---

## ELI5

Terraform is a tool that lets you describe your cloud infrastructure in code files instead of clicking around in the AWS console. You write what you want to exist, and Terraform figures out how to create it, update it, or delete it to match your description. A "module" is just a folder of Terraform files that you can reuse and pass inputs into, like a function.

---

## Core Concepts

### HCL (HashiCorp Configuration Language)

Terraform files use `.tf` extension and HCL syntax. Three main building blocks:

```text
# Resource — creates a real cloud thing
resource "aws_s3_bucket" "my_bucket" {
  bucket = "my-bucket-name"
}

# Data source — reads an existing cloud thing (doesn't create)
data "aws_caller_identity" "current" {}

# Variable — an input
variable "environment" {
  type    = string
  default = "staging"
}

# Output — an exported value other modules or humans can read
output "bucket_id" {
  value = aws_s3_bucket.my_bucket.id
}

# Local — a computed value used inside a module (not exported)
locals {
  name = "scorelab-${var.environment}"
}
```

References between resources are automatic dependencies. If resource B references `resource_a.id`, Terraform knows to create A first.

---

## Module Pattern

A module is a folder with at least one `.tf` file. The convention used in ScoreLab:

```text
modules/
└── vpc/
    ├── main.tf       # all resources
    ├── variables.tf  # inputs declared with `variable` blocks
    └── outputs.tf    # exports declared with `output` blocks
```

Call a module from the root:

```text
module "vpc" {
  source      = "./modules/vpc"
  environment = var.environment   # passing an input
  aws_region  = var.aws_region
  vpc_cidr    = var.vpc_cidr
}

# Access its outputs
resource "aws_something" "x" {
  vpc_id = module.vpc.vpc_id       # output from the vpc module
}
```

### Why modules matter

Modules keep concerns isolated. The `rds` module knows nothing about ECS. The `ecs` module knows nothing about how the VPC is structured — it just receives subnet IDs. This means each module can be read, changed, or replaced without understanding the whole infrastructure.

---

## Remote State (S3 Backend)

By default Terraform stores its state (a record of everything it created) in a local `terraform.tfstate` file. For team use and CI/CD, state must be stored remotely so every run reads the same current state.

ScoreLab uses S3 + DynamoDB:

```text
backend "s3" {
  bucket         = "scorelab-terraform-state"
  key            = "scorelab/terraform.tfstate"
  region         = "us-east-2"
  dynamodb_table = "scorelab-terraform-locks"
  encrypt        = true
}
```

- **S3** stores the state file
- **DynamoDB** prevents two `terraform apply` runs from colliding (locking)
- The S3 bucket and DynamoDB table must exist BEFORE `terraform init` — created once by `bootstrap.sh`

The backend config is the one thing that cannot use variables — the bucket name, key, and region must be literal strings.

---

## Provider Aliases

When resources in two different AWS regions are needed (e.g., ACM certificates for CloudFront must be in us-east-1, but everything else is in us-east-2), use a provider alias:

```text
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
}

module "something" {
  providers = {
    aws = aws.us_east_1
  }
}
```

ScoreLab currently doesn't need this because CloudFront uses the default `cloudfront.net` domain (no custom ACM cert in us-east-1 needed yet). When custom CloudFront domains are added, this will be required.

---

## Dependency Resolution

Terraform builds a dependency graph from references. No explicit ordering needed — if module B uses `module.a.some_output`, Terraform creates A first. Explicit dependency (for when there's no reference but ordering still matters):

```text
resource "aws_db_instance" "main" {
  depends_on = [aws_db_subnet_group.main]
}
```

### Circular dependency example (and the fix)

A circular dependency occurs when A needs B and B needs A. Common example: ECS needs a security group ID, and that security group wants to restrict inbound to only the ECS SG. Fix: define one security group first, then use `aws_security_group_rule` to add the ingress rule as a separate resource after both SGs exist.

---

## Sensitive Values

Mark outputs that contain secrets:

```text
output "db_password" {
  value     = random_password.db.result
  sensitive = true    # hides value in terraform plan/apply output
}
```

Sensitive outputs are still stored in state — state itself must be protected (S3 encryption + least-privilege IAM on the state bucket).

---

## `lifecycle` Blocks

Control Terraform's behavior around creating/destroying resources:

```text
resource "aws_acm_certificate" "main" {
  lifecycle {
    create_before_destroy = true   # zero-downtime cert rotation
  }
}

resource "aws_ecs_service" "ai_service" {
  lifecycle {
    ignore_changes = [task_definition]   # CI/CD pipeline owns deployments; Terraform doesn't overwrite
  }
}
```

The `ignore_changes` on ECS service task definition is important — otherwise every `terraform apply` would roll the service back to whatever image was current when Terraform last ran, overwriting what CI/CD deployed.

---

## The `for_each` Pattern

Used when you need one resource per item in a collection — common for ACM DNS validation records:

```text
resource "aws_route53_record" "validation" {
  for_each = {
    for dvo in aws_acm_certificate.main.domain_validation_options : dvo.domain_name => {
      name  = dvo.resource_record_name
      type  = dvo.resource_record_type
      value = dvo.resource_record_value
    }
  }

  name    = each.value.name
  records = [each.value.value]
}
```

`for_each` creates one resource instance per key in the map. Each instance is accessed as `resource_type.resource_name["key"]`.

---

## `random` Provider

For generating secrets Terraform manages:

```text
resource "random_password" "db" {
  length           = 32
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}
```

The result (`random_password.db.result`) is stored in Terraform state. Once generated it doesn't change unless explicitly tainted. This is how the RDS password is generated and stored in Secrets Manager without ever appearing in source code.

---

## `jsonencode` for Inline JSON

AWS policies and ECS container definitions require JSON. Use `jsonencode` instead of string literals — Terraform validates structure at plan time:

```text
policy = jsonencode({
  Version = "2012-10-17"
  Statement = [{
    Effect   = "Allow"
    Action   = ["s3:GetObject"]
    Resource = "*"
  }]
})
```

---

## terraform fmt Alignment Rules

`terraform fmt` aligns `=` signs within groups of consecutive attribute assignments. The rule that trips people up:

**A multi-line value breaks the alignment group.** Any attribute whose value spans multiple lines is treated as its own group of one. Only consecutive attributes where all values fit on a single line are aligned together.

```text
# Version and Statement are NOT aligned — Statement's value is multi-line
Version = "2012-10-17"
Statement = [{
  ...
}]

# Effect, Principal, Action ARE aligned — Principal's value is inline (one line)
Effect    = "Allow"
Principal = { Service = "ecs-tasks.amazonaws.com" }
Action    = "sts:AssumeRole"

# Effect is NOT aligned with Action or Resource — Action's value is multi-line
Effect = "Allow"
Action = [
  "logs:CreateLogStream",
  "logs:PutLogEvents"
]
Resource = "arn:aws:logs:..."
```

The column for an alignment group is: `max_key_length + 1`. Each shorter key is padded with spaces to reach that column.

**Practical rule:** don't manually space `=` signs in Terraform files. Let `terraform fmt` do it. Install terraform locally (`winget install HashiCorp.Terraform`) and run `terraform fmt -diff -recursive ./infra` to see exactly what fmt wants before committing.

---

## Workflow in CI (ScoreLab Pattern)

| Job | When | What it does |
|-----|------|-------------|
| `validate` | Every PR + push | `init -backend=false`, `fmt -check`, `validate` — no AWS creds needed |
| `plan-staging` | PR only, bootstrap done | `init` with real backend, `plan` against staging.tfvars.example |
| `apply-staging` | Merge to main, bootstrap done | `apply` staging |
| `apply-production` | Release tag | `apply` production — requires manual approval in GitHub env |

`terraform init -backend=false` is the key to running format checks and validation without needing the S3 backend to exist.

`plan-staging` and `apply-staging` are gated on `vars.BOOTSTRAP_COMPLETE == 'true'` (a GitHub Actions repository variable). Until that variable is set, these jobs are skipped — not failed. Set it in Settings → Variables → Actions after running `bootstrap.sh` per Issue #27.

---

## Common Gotchas

- **State is truth.** If you manually change something in the AWS console, `terraform plan` will show it as a diff and try to revert it. Don't manually manage what Terraform owns.
- **`terraform destroy` is permanent.** With `deletion_protection = true` on RDS, Terraform will error before destroying it — intentional.
- **Secrets in state.** Random passwords and Secrets Manager values appear in the state file. The S3 state bucket must be encrypted and have least-privilege access.
- **Backend can't use variables.** The S3 bucket name, key, and region in the `backend` block are always literal strings.
- **Order of `terraform apply` matters across modules.** If the ACM cert DNS validation record isn't created before the ALB references the cert ARN, the cert won't be issued and the ALB HTTPS listener will fail to create. Terraform handles this automatically via the dependency graph — don't manually reorder `module` blocks.
- **Security group rule descriptions are ASCII-only.** The AWS provider enforces `^[0-9A-Za-z_ .:/()#,@\[\]+=&;{}!$*-]*$` on ingress/egress `description` fields. Em dashes (—), right arrows (→), and any other Unicode outside that set will fail `terraform validate`. Use regular hyphens and plain English.
- **`aws_s3_bucket_lifecycle_configuration` rules require a `filter` block.** Omitting it is a warning today and will be an error in a future provider version. Use `filter {}` (empty) to apply the rule to all objects, or `filter { prefix = "some/prefix/" }` to scope it.
