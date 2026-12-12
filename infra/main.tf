# ---------------------------------------------------------------
# main.tf — describes the AWS things we want. Terraform reads this
# and creates them. Each `resource` block = one thing in AWS.
# ---------------------------------------------------------------

terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws" # the plugin that talks to AWS
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.region
}

# Look up the newest Ubuntu 24.04 image (AMI = the OS "disk template").
# AWS publishes the current ID in a public parameter, so we never hardcode it.
data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

# Use the default network AWS gives every account (a "VPC"), keeps this simple.
data "aws_vpc" "default" {
  default = true
}

# SSH key: uploads YOUR public key so you can log in. (Private key never leaves your laptop.)
resource "aws_key_pair" "app" {
  key_name   = "tasks-app-key"
  public_key = file(pathexpand(var.public_key_path))
}

# Security group = the instance's firewall.
resource "aws_security_group" "app" {
  name        = "tasks-app-sg"
  description = "web from anywhere, ssh from my IP only"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "SSH (only you)"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip_cidr]
  }

  egress { # allow all outgoing traffic (to download Docker, images, etc.)
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# The server itself.
resource "aws_instance" "app" {
  ami                    = data.aws_ssm_parameter.ubuntu.value
  instance_type          = var.instance_type
  key_name               = aws_key_pair.app.key_name
  vpc_security_group_ids = [aws_security_group.app.id]

  root_block_device {
    volume_size = 20 # GB of disk; postgres data + docker images live here
    volume_type = "gp3"
  }

  # Runs once, as root, on first boot: installs Docker.
  user_data = <<-EOT
    #!/bin/bash
    set -eux
    curl -fsSL https://get.docker.com | sh
    usermod -aG docker ubuntu
  EOT

  tags = { Name = "tasks-app" }
}

# Elastic IP = a fixed public address. Without it the IP changes on every stop/start.
resource "aws_eip" "app" {
  instance = aws_instance.app.id
  domain   = "vpc"
}
