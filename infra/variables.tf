# Inputs you can change. Defaults are fine except my_ip_cidr (required).

variable "region" {
  description = "AWS region to deploy in"
  type        = string
  default     = "ap-southeast-1"
}

variable "instance_type" {
  description = "Server size. t3.micro = 2 vCPU, 1 GB RAM, free-tier eligible"
  type        = string
  default     = "t3.micro"
}

variable "public_key_path" {
  description = "Path to your SSH PUBLIC key"
  type        = string
  default     = "~/.ssh/id_ed25519.pub"
}

variable "my_ip_cidr" {
  description = "Your public IP + /32, e.g. 203.0.113.7/32. Find it: curl ifconfig.me"
  type        = string
}
