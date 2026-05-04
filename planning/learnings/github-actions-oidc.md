# GitHub Actions OIDC (OpenID Connect) Authentication

**Related issues:** #8

---

## ELI5

The old way to let GitHub Actions talk to AWS was to create an IAM user, generate access keys, and paste them into GitHub Secrets. Those keys are long-lived — if they leak, an attacker has persistent access to your AWS account. OIDC is the new way: GitHub generates a temporary token for each workflow run, AWS validates that token, and issues a short-lived credential. No stored secrets. The credential expires when the job ends.

---

## How It Works

```text
1. GitHub Actions job starts
2. GitHub generates a signed JWT for this specific run:
   - repo: mbinkley08/scorelab
   - ref: refs/heads/main
   - workflow: ai-service.yml
   - expiry: end of this job
3. Job calls aws sts assume-role-with-web-identity, presenting the JWT
4. AWS validates the JWT signature against GitHub's OIDC provider
5. AWS checks: does the JWT match the trust policy conditions?
   - Is the repo mbinkley08/scorelab? ✓
   - Is the audience sts.amazonaws.com? ✓
6. AWS returns temporary credentials (access key + secret + session token)
   valid for ~1 hour
7. Job uses credentials normally; they auto-expire when the job ends
```

No stored credentials in GitHub. No long-lived IAM user keys. Even if the token somehow leaked, it would be unusable within hours.

---

## Terraform Setup (ScoreLab)

```text
# Register GitHub as a trusted OIDC provider with AWS
resource "aws_iam_openid_connect_provider" "github" {
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = ["6938fd4d98bab03faadb97b34396831e3780aea1"]
}

# IAM role that GitHub Actions can assume
resource "aws_iam_role" "github_actions" {
  assume_role_policy = jsonencode({
    Statement = [{
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringLike   = { "token.actions.githubusercontent.com:sub" = "repo:mbinkley08/scorelab:*" }
        StringEquals = { "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com" }
      }
    }]
  })
}
```

The `sub` condition restricts which repos and branches can assume the role. `repo:mbinkley08/scorelab:*` allows any branch/tag in the scorelab repo. You can tighten this to `repo:mbinkley08/scorelab:ref:refs/heads/main` to only allow the main branch.

---

## Using OIDC in a Workflow

```text
permissions:
  id-token: write   # required — allows the job to request an OIDC token
  contents: read

steps:
  - uses: aws-actions/configure-aws-credentials@v4
    with:
      role-to-assume: ${{ secrets.AWS_ROLE_ARN }}
      aws-region: us-east-2
```

The `role-to-assume` is the ARN of the IAM role created by Terraform. It's not a secret in the traditional sense (an attacker with the ARN can only assume the role if they're running from the right GitHub repo), but storing it as a GitHub Secret is standard practice.

---

## ScoreLab Status

The IAM OIDC provider and `github_actions` IAM role are defined in `modules/iam/main.tf` and created during the first `terraform apply` (Issue #27). The `ai-service.yml` and `nextjs.yml` workflows currently use `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` secrets. Switching to OIDC is a follow-up improvement:

1. After first `terraform apply`: `terraform output github_actions_role_arn`
2. Add `AWS_ROLE_ARN` as a GitHub Actions secret with that value
3. Update the workflow to use `role-to-assume` instead of access key secrets
4. Remove the `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` secrets

This is a clean improvement to make after Issue #27, not a blocker.

---

## Why the Thumbprint

The `thumbprint_list` in the OIDC provider is the SHA-1 fingerprint of GitHub's OIDC endpoint's TLS certificate root CA. AWS uses it to validate that it's actually talking to GitHub. The value `6938fd4d98bab03faadb97b34396831e3780aea1` is GitHub's published thumbprint. It changes if GitHub rotates their certificate authority — rare, but when it happens Terraform needs updating.

---

## Key Takeaway

OIDC is the correct pattern for all CI/CD → cloud authentication. Long-lived access keys are a security liability. The Terraform infrastructure for OIDC is already in place — the workflow migration to use it is a one-day task after the first apply.
