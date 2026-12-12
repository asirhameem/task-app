# Terraform Crash Course (for this project)

Goal: after 30 minutes you can read `infra/*.tf`, change it safely, and avoid surprise AWS bills.

## 1. What Terraform is
You write **what you want** ("one server, one firewall") in text files. Terraform compares that to **what exists** in AWS and makes the difference happen. This style is called *declarative* / *infrastructure as code*.

Why not click in the AWS console? Files can be reviewed, versioned in git, repeated, and deleted in one command.

## 2. The mental model
```
 your .tf files  --(plan)-->  diff  --(apply)-->  real AWS
        ^                                           |
        +------------ state file (notebook) <-------+
```
- **Provider**: plugin that knows an API (we use `aws`).
- **Resource**: a thing Terraform creates (`aws_instance`, `aws_security_group`).
- **Data source**: a thing Terraform only *looks up* (`data "aws_vpc" "default"`).
- **State** (`terraform.tfstate`): Terraform's record of what it made. Lose it and Terraform forgets the server exists. Never edit by hand, never commit it (it can contain secrets).

## 3. The 5 commands
| Command | Does | Safe? |
|---|---|---|
| `terraform init` | downloads providers into `.terraform/` (run once per folder) | yes |
| `terraform validate` | checks syntax | yes |
| `terraform plan` | shows what *would* change | yes, changes nothing |
| `terraform apply` | does it (asks `yes`) | creates/changes things, costs money |
| `terraform destroy` | deletes everything it manages | destructive |

Habit: always read the `plan`. Symbols: `+` create, `~` change in place, `-` destroy, `-/+` destroy and recreate (watch this one: recreating a server loses its disk data).

## 4. The language (HCL) in 6 pieces
All examples are from `infra/`.

**Resource**: `resource "<type>" "<local_name>" { ... }`
```hcl
resource "aws_instance" "app" {
  instance_type = var.instance_type
  tags = { Name = "tasks-app" }
}
```
**Variable** (input): declared in `variables.tf`, used as `var.name`, set in `terraform.tfvars`, with `-var 'x=1'`, or env `TF_VAR_x`.
```hcl
variable "my_ip_cidr" { type = string }        # no default = required
```
**Output**: values printed after apply, readable with `terraform output -raw public_ip`.
**Reference**: `aws_security_group.app.id` = `<type>.<name>.<attribute>`. This is how resources connect. Terraform builds a dependency graph from references, so it creates the security group *before* the instance that uses it. You never write the order.
**Data source reference**: `data.aws_vpc.default.id`.
**Functions / strings**: `file(pathexpand("~/.ssh/id.pub"))`, `"http://${aws_eip.app.public_ip}"`.

`#` starts a comment. Types: `string`, `number`, `bool`, `list(string)`, `map(string)`.

## 5. Walkthrough of our `main.tf`
1. `provider "aws"`: which cloud and region.
2. `data "aws_ssm_parameter" "al2023"`: asks AWS for the current Amazon Linux 2023 image ID so we don't hardcode one.
3. `aws_key_pair`: uploads your **public** SSH key.
4. `aws_security_group`: firewall. `ingress` = incoming (80 from anywhere, 22 from your IP), `egress` = outgoing (all).
5. `aws_instance`: the server; `user_data` is a script run once at first boot (swap + Docker).
6. `aws_eip`: fixed public IP attached to the server.

## 6. A normal day
```bash
cd infra
terraform plan                 # what would change?
terraform apply                # do it
terraform output app_url       # where is it?
terraform destroy              # done for the day / project
```
Change something: edit a `.tf`, `plan`, read it, `apply`. Example: `instance_type = "t3.small"` → plan says `~ update in-place` (stop/start, same disk) and you keep the data.

## 7. State, in practice
- Lives in `infra/terraform.tfstate` (local). Fine for one person.
- `terraform state list` shows managed things. `terraform show` prints them.
- Team use later: move state to an S3 bucket (a "remote backend") with locking. Not needed now.
- Someone clicks and changes the resource in the console? Next `plan` shows drift and tries to revert it.

## 8. Mistakes beginners hit
- **Forgetting `destroy`** → bill keeps running. Set a Budget alert.
- **Committing secrets** (`tfstate`, `tfvars`, AWS keys). Our `.gitignore` covers them.
- **Not reading the plan**, then `-/+` deletes a server holding data. Postgres data lives on the server's disk here; back it up (`deploy/RUNBOOK.md`).
- **IP changed** → SSH blocked: update `my_ip_cidr`, apply.
- **Wrong region**: the console only shows resources for the region selected top-right.
- **Editing in console AND Terraform**: pick one.
- `Error: No valid credential sources` → run `aws configure`.

## 9. Cheat sheet
```bash
terraform fmt            # auto-format files
terraform validate
terraform plan -out p    # save a plan
terraform apply p        # apply exactly that plan
terraform output
terraform state list
terraform destroy -target=aws_instance.app   # delete one thing (rare)
```
Useful AWS checks: `aws sts get-caller-identity` (who am I), `aws ec2 describe-instances --query 'Reservations[].Instances[].[InstanceId,State.Name]' --output table`.

## 10. Exercises (use `plan`; apply only if you want to)
1. Change `volume_size` to 30. What does plan say (`~` or `-/+`)?
2. Add an `output "instance_id"` printing `aws_instance.app.id`.
3. Add a `tags = { Project = "tasks" }` to the security group.
4. Open port 443 by adding an `ingress` block. What changes?
5. Run `terraform destroy`, then `apply` again. Notice you get a new IP and an empty database: infrastructure is disposable, data needs backups.

## 11. Where next
Official tutorials: developer.hashicorp.com/terraform/tutorials/aws-get-started. Later topics: modules (reusable bundles), remote state, workspaces, CI/CD (`plan` on pull request).
