# Infra: how the AWS server is configured with Terraform

Terraform creates one small EC2 server that runs the app's three Docker containers. This file explains what each part of the configuration does and how to operate it. For the app itself, see the [root README](../README.md).

```mermaid
flowchart TB
  L["Your laptop<br/>terraform apply, ssh, deploy.sh"] --> AWS
  subgraph AWS["AWS ap-southeast-1, default VPC"]
    AMI["data: Amazon Linux 2023 AMI<br/>(newest x86_64)"] -->|boots from| EC2
    KP["aws_key_pair<br/>tasks-app-key"] -->|login key| EC2
    SG["aws_security_group<br/>tasks-app-sg"] -->|firewall| EC2
    EC2["aws_instance tasks-app<br/>t3.micro, 20 GB gp3<br/>user_data: swap + Docker"]
    EIP["aws_eip<br/>fixed public IP"] -->|attached to| EC2
  end
  U[Web users] -->|80 / 443| EIP
```

## Files

| File | Purpose |
| --- | --- |
| `main.tf` | The resources: AMI lookup, key pair, security group, instance, Elastic IP |
| `variables.tf` | Inputs (region, instance type, public key path, your IP range) |
| `outputs.tf` | Printed after apply: `public_ip`, `ssh_command`, `app_url` |
| `terraform.tfvars` | Your values. **Git-ignored.** Copy from `terraform.tfvars.example` |

## What gets created

Four resources and two lookups (data sources that read existing things and create nothing):

| Name | Type | What it does |
| --- | --- | --- |
| `al2023` | data `aws_ami` | Finds the newest Amazon Linux 2023 x86_64 image, so no image ID is hard-coded |
| default VPC | data `aws_vpc` | Uses the account's default network. Keeps the setup simple |
| `app` | `aws_key_pair` | Uploads **your public key** as `tasks-app-key`. The private key never leaves your laptop |
| `app` | `aws_security_group` | The firewall, `tasks-app-sg` (rules below) |
| `app` | `aws_instance` | The server: `t3.micro`, 20 GB gp3 disk, tagged `tasks-app` |
| `app` | `aws_eip` | A fixed public IPv4 address, so the address survives a stop and start |

### Firewall rules (security group)

| Direction | Port | From | Why |
| --- | --- | --- | --- |
| Inbound | 80 | `0.0.0.0/0` | The website, and Let's Encrypt's HTTP validation |
| Inbound | 443 | `0.0.0.0/0` | The website over HTTPS |
| Inbound | 22 | `my_ip_cidr` | SSH, only from the range you set |
| Outbound | all | `0.0.0.0/0` | Pulling Docker images, OS packages, talking to Let's Encrypt |

Ports 4000 (API) and 5432 (Postgres) are deliberately not open. They are reachable only inside Docker's network.

### First-boot script (`user_data`)

Runs once as root when the instance first starts:

1. Creates a **2 GB swap file**. A `t3.micro` has 1 GB of RAM, and swap stops memory-hungry steps from being killed.
2. Installs **Docker** from the Amazon Linux repo.
3. Installs the **Docker Compose plugin**.
4. Enables Docker at boot and adds `ec2-user` to the `docker` group.

It does **not** start the app and does **not** get a certificate. The Elastic IP is attached after boot, and the app is deployed from your laptop by `deploy/deploy.sh`.

## Variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `region` | `ap-southeast-1` | AWS region |
| `instance_type` | `t3.micro` | 2 vCPU, 1 GB RAM |
| `public_key_path` | `~/.ssh/id_ed25519.pub` | SSH **public** key uploaded to AWS |
| `my_ip_cidr` | none (required) | The range allowed to SSH, such as `203.0.113.7/32` |

**Choosing `my_ip_cidr`:** check your IP with `curl ifconfig.me` and use `x.x.x.x/32`. Some ISPs send your traffic out through a pool of addresses, so AWS may see a different IP than `ifconfig.me` shows. Compare with `curl https://checkip.amazonaws.com`. If they differ or keep changing, allow the whole block, for example `103.129.238.0/24`. SSH still needs your private key, since password login is off.

## One-time setup

1. **AWS account**, with MFA enabled on the root user. Don't use root day to day.
2. **IAM user** for Terraform with the `AmazonEC2FullAccess` policy, and an access key for CLI use.
3. **Tools** (macOS): `brew install awscli` and `brew tap hashicorp/tap && brew install hashicorp/tap/terraform`
4. `aws configure` with the key, secret and region `ap-southeast-1`. Check with `aws sts get-caller-identity`.
5. An SSH key at `~/.ssh/id_ed25519.pub` (or `ssh-keygen -t ed25519`).

## Usage

```bash
cd infra
cp terraform.tfvars.example terraform.tfvars   # set my_ip_cidr
terraform init                                  # once: downloads the AWS plugin
terraform plan                                  # preview, changes nothing
terraform apply                                 # creates everything (type yes)
```

It prints `public_ip`, `ssh_command` and `app_url`. Wait 2 to 3 minutes for first boot to finish, then check with `ssh ec2-user@<public_ip> docker compose version`.

Then deploy the app from the repo root (Terraform only prepares the server):

```bash
SERVER_IP=<public_ip> DOCKERHUB_USER=<dockerhub-user> bash deploy/deploy.sh
```

Open `https://<public_ip>`. Details of the build, push and deploy flow are in the root README.

| Command | Effect |
| --- | --- |
| `terraform plan` | Shows what would change. Run it before every apply |
| `terraform apply` | Creates or updates to match the `.tf` files |
| `terraform output` | Prints the IP and URLs again |
| `terraform destroy` | Deletes the server, its disk (**and the database**), the IP, the firewall and the key pair |

After a `destroy` and a new `apply`, the server gets a **new IP** and an empty database. Run `deploy.sh` again with the new `public_ip`.

## State

Terraform records what it created in `terraform.tfstate` in this folder (local state). It is git-ignored: don't commit or delete it, because without it Terraform loses track of the resources. If this ever becomes a team project, move the state to a shared remote backend such as S3.

## Gotchas

- **SSH times out:** your public IP changed or the ISP rotates addresses. Update `my_ip_cidr` in `terraform.tfvars` and run `terraform apply`. It changes only the security group.
- **Don't rename the security group or change its `description`.** Either forces a replacement, and because the group has a fixed name and is attached to the running instance, the apply stalls. Rule changes (ports and ranges) are applied in place and are safe.
- **Image updates:** the AMI lookup uses `most_recent = true`. When Amazon publishes a new image, a later `terraform plan` can propose replacing the instance. Read the plan before applying, and consider `lifecycle { ignore_changes = [ami] }` if that happens.
- **The server is x86_64.** Build images with `--platform linux/amd64`, or containers fail with `exec format error`.
- **Tight on memory:** 1 GB of RAM plus swap is fine for this app. If containers get killed, set `instance_type = "t3.small"` and apply.

## Cost

Prices for `ap-southeast-1`, on demand:

| Item | Rate | Per day | Per month (730 h) |
| --- | --- | --- | --- |
| `t3.micro` instance | $0.0132 per hour | $0.32 | $9.64 |
| Public IPv4 address | $0.005 per hour | $0.12 | $3.65 |
| 20 GB gp3 disk | $0.096 per GB-month | $0.06 | $1.92 |
| **Total** | | **about $0.50** | **about $15** |

A stopped instance stops the compute charge, but the disk and the IP keep billing. Only `terraform destroy` brings it to zero. New accounts may be covered by the free tier or credits, so check Billing, and set a budget alert.

## Safety notes

- Never commit `terraform.tfstate`, `terraform.tfvars`, `deploy/.env` or AWS keys. All are git-ignored.
- The app has no login: anyone with the URL can edit tasks. Fine for a demo, so add authentication before real use.
- Port 80 stays open on purpose, because Let's Encrypt validates the IP certificate over HTTP.
