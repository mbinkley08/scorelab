#!/usr/bin/env bash
# One-time bootstrap: creates the S3 bucket and DynamoDB table used for Terraform remote state.
# Run once manually before the first `terraform init`.
# Requires AWS CLI configured with credentials that have S3 and DynamoDB permissions.
#
# Usage: bash bootstrap.sh

set -euo pipefail

REGION="us-east-2"
BUCKET="scorelab-terraform-state"
TABLE="scorelab-terraform-locks"

echo "Creating S3 bucket: $BUCKET in $REGION..."
aws s3api create-bucket \
  --bucket "$BUCKET" \
  --region "$REGION" \
  --create-bucket-configuration LocationConstraint="$REGION"

echo "Enabling versioning on $BUCKET..."
aws s3api put-bucket-versioning \
  --bucket "$BUCKET" \
  --versioning-configuration Status=Enabled

echo "Enabling server-side encryption on $BUCKET..."
aws s3api put-bucket-encryption \
  --bucket "$BUCKET" \
  --server-side-encryption-configuration '{
    "Rules": [{
      "ApplyServerSideEncryptionByDefault": {
        "SSEAlgorithm": "AES256"
      },
      "BucketKeyEnabled": true
    }]
  }'

echo "Blocking public access on $BUCKET..."
aws s3api put-public-access-block \
  --bucket "$BUCKET" \
  --public-access-block-configuration \
    "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

echo "Creating DynamoDB table: $TABLE..."
aws dynamodb create-table \
  --table-name "$TABLE" \
  --attribute-definitions AttributeName=LockID,AttributeType=S \
  --key-schema AttributeName=LockID,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region "$REGION"

echo ""
echo "Bootstrap complete. You can now run: terraform init"
