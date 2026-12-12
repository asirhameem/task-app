# Infra: create the EC2 server with Terraform

## The concepts (5 minutes)
- **AWS** rents you computers and networking by the hour.
- **EC2 instance** = one virtual server. Ours runs Amazon Linux 2023 + Docker, and Docker runs your 3 containers (db, api, web).
- **Security group** = firewall. We open port 80 (website) to everyone and port 22 (SSH login) to *only your IP*.
- **Elastic IP** = a fixed public IP so the address doesn't change on restart.
- **Terraform** = you describe the above in `.tf` files; it creates/updates/deletes them for you. Key commands:
  - `terraform init` download the AWS plugin (once)
  - `terraform plan` preview changes, touches nothing
  - `terraform apply` really create them
  - `terraform destroy` delete everything (stops billing)
- **State** (`terraform.tfstate`) = Terraform's notebook of what it created. Don't delete or commit it.

Files: `main.tf` (the resources), `variables.tf` (inputs), `outputs.tf` (what gets printed).

## One-time setup
1. **AWS account**: sign up at aws.amazon.com. Enable MFA on the root user, then don't use root day-to-day.
2. **IAM user** (a limited login for Terraform): Console → IAM → Users → Create user → attach policy `AmazonEC2FullAccess` → Security credentials → Create access key (CLI use). Save the key ID + secret.
3. **Install tools** (mac): `brew install awscli` and `brew tap hashicorp/tap && brew install hashicorp/tap/terraform`
4. `aws configure` → paste key ID, secret, region (`ap-southeast-1`), output `json`. Check: `aws sts get-caller-identity`
5. SSH key: you already have `~/.ssh/id_ed25519.pub`. (Otherwise `ssh-keygen -t ed25519`.)

## Create the server
```bash
cd infra
cp terraform.tfvars.example terraform.tfvars
# edit my_ip_cidr: get your IP with `curl ifconfig.me`, write it as x.x.x.x/32
terraform init
terraform plan      # read it: should say "4 to add" (key pair, security group, instance, Elastic IP)
terraform apply     # type yes
```
It prints `public_ip`, `ssh_command`, `app_url`. Wait ~2 min for Docker to finish installing (`ssh ...` then `docker --version`).

## Deploy the app onto it
From the repo root on your laptop (replace IP):
```bash
IP=$(terraform -chdir=infra output -raw public_ip)
rsync -az --exclude node_modules --exclude .git --exclude dist --exclude deploy/.env --exclude infra ./ ec2-user@$IP:~/app/
ssh ec2-user@$IP
cd ~/app/deploy
echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" > .env
docker compose up -d --build --wait
bash smoke.sh
```
Open `app_url` in a browser. Redeploys: re-run the rsync and `docker compose up -d --build --wait`. More (backups, HTTPS): `deploy/RUNBOOK.md`.
(If ssh says "docker: permission denied", log out and back in once.)

## Cost and cleanup
We use `t3.micro` (1 GB RAM), which is free-tier eligible. Free tier details depend on when your account was created:
- Accounts made **before July 2025**: 750 hrs/month of t3.micro, 30 GB disk and 750 hrs of public IPv4 for 12 months. One instance running 24/7 fits.
- Accounts made **after** that: a credit-based free plan (check Billing → Free Tier in the console). t3.micro is eligible.
- Outside free tier: roughly US$8/month for the instance + ~US$3.6 for the public IP + disk.
Check the Billing console after a day, and set a budget alert (Billing → Budgets → US$5).
**When done: `terraform destroy`** (type yes). Verify in the EC2 console that nothing remains.

1 GB RAM is tight: the first `docker compose up --build` takes a few minutes (swap is configured for you). If it is still too slow or gets killed, set `instance_type = "t3.small"` in `terraform.tfvars` and `terraform apply`.

## Safety notes
- Never commit `terraform.tfstate`, `terraform.tfvars`, `deploy/.env` or AWS keys (all gitignored here).
- If your home IP changes, SSH stops working: update `my_ip_cidr`, run `terraform apply`.
- Port 80 is plain HTTP and the app has no login: anyone with the URL can edit tasks. Fine for a demo; add HTTPS/auth before real use.
