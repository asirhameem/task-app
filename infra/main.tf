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

# Look up the newest Amazon Linux 2023 image (AMI = the OS "disk template").
# Terraform asks EC2 for the newest matching image, so we never hardcode an ID.
data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]
  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-kernel-*-x86_64"]
  }
  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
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
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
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
  ami                    = data.aws_ami.al2023.id
  instance_type          = var.instance_type
  key_name               = aws_key_pair.app.key_name
  vpc_security_group_ids = [aws_security_group.app.id]

  root_block_device {
    volume_size = 20 # GB of disk (free tier allows up to 30); postgres data + docker images live here
    volume_type = "gp3"
  }

  # Runs once, as root, on first boot: swap + Docker + Compose.
  user_data = <<-EOT
    #!/bin/bash
    set -eux
    # t3.micro has only 1 GB RAM; 2 GB swap stops `npm run build` being killed
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
    # Docker + Compose plugin (Amazon Linux 2023)
    dnf install -y docker
    mkdir -p /usr/local/lib/docker/cli-plugins
    curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \
      -o /usr/local/lib/docker/cli-plugins/docker-compose
    chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
    systemctl enable --now docker
    usermod -aG docker ec2-user
  EOT

  tags = { Name = "tasks-app" }
}

# Elastic IP = a fixed public address. Without it the IP changes on every stop/start.
resource "aws_eip" "app" {
  instance = aws_instance.app.id
  domain   = "vpc"
}
