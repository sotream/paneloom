# Deploy guide

From "I have the image" to a running service on Kubernetes (EKS), ECS on Fargate or Compose. Every file, variable, probe and command named here exists in this repository: the variables are in [configuration.md](configuration.md), the examples in [../deploy/](../deploy/README.md), the commands in `packages/backend/src/cli.ts`. The guide contains no secret: values in angle brackets are yours to fill in, and the two placeholder values of the Secret example are ones the service refuses at start.

## Before you start

- **No image is published yet.** Until the first release, build it yourself (next section). The image reference in `deploy/k8s` and `deploy/ecs` is a placeholder (`ghcr.io/sotream/paneloom@sha256:` and zeros); you override it with your own digest as shown below, and it is replaced in the repository only after the first release ([release-checklist.md](release-checklist.md), "After the first release").
- The image is one process, `paneloom serve`, with the entrypoint `["/nodejs/bin/node","/app/dist/cli.js"]`, user `65532`, port `8080`, a read-only root file system and no shell. `paneloom migrate` applies the migrations of the internal store and exits; `paneloom healthcheck [livez|readyz|startupz]` is the container health check.
- Required to start `serve`: `DATABASE_URL` (or `DATABASE_URL_FILE`), `AUTH_TOKEN` (or `AUTH_TOKEN_FILE`) and `SECRET_KEY` (during a key rotation also `SECRET_KEY_PREVIOUS`, see [operations.md](operations.md)). Also set `PUBLIC_URL` to the origin people open (any other `Host` is answered `421`) and `TRUST_PROXY` behind a proxy. The rest, with defaults, is in [configuration.md](configuration.md). The examples set none of `SANDBOX_WRITER_URL` and `SANDBOX_READER_URL`, so CSV upload is off in `deploy/k8s` and `deploy/ecs`.
- Migrations run on their own step before a new version takes traffic, never from the replicas (`AUTO_MIGRATE` is for the Compose quick start only). They are forward-only: see [upgrade.md](upgrade.md).
- Deploy by digest (`@sha256:...`), never by a tag. A tag can move; a digest cannot.

## Build locally

```sh
# both platforms into an OCI archive (no registry needed; a multi-platform result cannot be loaded by every Docker daemon)
docker buildx create --name paneloom --driver docker-container --use
docker buildx build --platform linux/amd64,linux/arm64 \
  --build-arg VERSION=0.0.0-local --build-arg REVISION="$(git rev-parse HEAD)" --build-arg CREATED="$(git show -s --format=%cI HEAD)" \
  --output type=oci,dest=paneloom.tar .

# one platform, loaded into the local daemon
docker buildx build --platform linux/amd64 --load --tag paneloom:local .
```

The three build arguments only set the `org.opencontainers.image.version`, `revision` and `created` labels; they default to `0.0.0-dev`, `unknown` and `1970-01-01T00:00:00Z`. Use `linux/arm64` for Graviton or Apple silicon.

## Push to your registry

Push the multi-platform image straight from the build, then use the digest the registry reports.

```sh
# GHCR, with a token of your own that may write packages
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u <your-user> --password-stdin
docker buildx build --platform linux/amd64,linux/arm64 --tag ghcr.io/<your-org>/paneloom:<tag> --push .

# ECR
aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <account>.dkr.ecr.<region>.amazonaws.com
docker buildx build --platform linux/amd64,linux/arm64 --tag <account>.dkr.ecr.<region>.amazonaws.com/paneloom:<tag> --push .

docker buildx imagetools inspect <your-image>:<tag>     # the line "Digest:" is what you deploy
```

In the manifests below, `ghcr.io/sotream/paneloom` stands for your image name and the digest for yours.

## Pull the published image

Once a release exists (see [../CHANGELOG.md](../CHANGELOG.md) and the GitHub release page):

```sh
docker pull ghcr.io/sotream/paneloom@sha256:<digest>
```

A release carries the tags `vX.Y.Z`, `X.Y` (the newest patch of that line) and `latest` (the newest stable version). A pre-release carries its exact tag only. Use them to find a version; deploy the digest. Old versions get no fixes unless [support.md](support.md) says so.

## Verify the image

Releases are signed without a key: the workflow `.github/workflows/release.yaml` signs with its GitHub identity (keyless, through Sigstore), and the signature is recorded in the public Rekor log. That is why the first release comes after the repository is public. Verify with [cosign](https://docs.sigstore.dev/cosign/overview/) 3.x (the pipeline signs with v3.1.4; the flags below are the ones of its `verify` and `verify-attestation`), by digest:

```sh
cosign verify \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '^https://github\.com/sotream/paneloom/\.github/workflows/release\.yaml@refs/(tags/v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?|heads/main)$' \
  ghcr.io/sotream/paneloom@sha256:<digest>
```

A pass means: the digest was signed by that workflow file, in `sotream/paneloom`, on a `v` tag or on `main`, through GitHub Actions. It does not mean the code is free of bugs. A failure means the image is not from this pipeline (another repository, another workflow, no signature, or a changed digest): do not run it. A stricter check pins the exact tag with `--certificate-identity https://github.com/sotream/paneloom/.github/workflows/release.yaml@refs/tags/vX.Y.Z`.

The signature covers the index digest and each platform manifest. Each platform manifest also has two attestations, the SPDX bill of materials and the build provenance:

```sh
docker buildx imagetools inspect ghcr.io/sotream/paneloom@sha256:<digest> --format '{{json .Manifest.Manifests}}'   # platform digests; ignore the entries whose platform is "unknown" (attestations)
for type in spdxjson slsaprovenance1; do
  cosign verify-attestation --type "$type" \
    --certificate-oidc-issuer https://token.actions.githubusercontent.com \
    --certificate-identity-regexp '^https://github\.com/sotream/paneloom/\.github/workflows/release\.yaml@refs/(tags/v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?|heads/main)$' \
    ghcr.io/sotream/paneloom@sha256:<platform-digest>
done
```

The SPDX files attached to a GitHub release are copies for convenience; verify the attestation, not the file. The provenance is SLSA v1 (`slsaprovenance1`), the version the pipeline asks BuildKit for; the release notes state it if it changes.

## PostgreSQL for the internal store

Paneloom needs PostgreSQL 16 or newer and a database of its own for its internal store ([install.md](install.md)). The role in `DATABASE_URL` owns that database and may create tables: migrations create them, and the examples use one role and one URL for `migrate` and `serve`. The URL goes unchanged to node-postgres (8.23), so its TLS options are the ones node-postgres reads from the URL. Tested against a PostgreSQL 18 that accepts TLS only, with a private CA: `sslmode=verify-full&sslrootcert=/path/to/ca.pem` connects over TLS and `paneloom migrate` runs; a CA file that did not sign the server certificate, or `verify-full` with no `sslrootcert` for a private CA, is refused. `prefer`, `require` and `verify-ca` behave like `verify-full` (node-postgres prints a warning saying so), so `require` alone fails against a private CA instead of skipping the check; add `uselibpqcompat=true` for the libpq meaning of the modes. `sslmode=no-verify` encrypts without checking who answers; do not use it. A URL without `sslmode`, or with `disable`, does not use TLS. The path in `sslrootcert` is read inside the container, so mount the CA file (a Secret or ConfigMap volume in Kubernetes, a bind mount in Compose). A host name not in the certificate was not tested. The default `verify-full` of [security.md](security.md) is about data sources, not the store.

```sh
# the database and a role of their own (psql as an administrator; the password is yours)
psql -c "CREATE ROLE paneloom LOGIN PASSWORD '$DB_PASSWORD'" -c "CREATE DATABASE paneloom OWNER paneloom"
# DB_PASSWORD is a password you generate; DATABASE_URL=postgres://paneloom:${DB_PASSWORD}@<host>:5432/paneloom
```

On Amazon RDS (AWS facts, not repository behavior): create a database and a role of their own as above, allow the pods or tasks in the security group and nothing else, turn `rds.force_ssl` on and use the RDS CA bundle. CSV upload is optional and needs a second database with two roles (`SANDBOX_WRITER_URL`, `SANDBOX_READER_URL`, both or neither; `deploy/postgres-init/01-sandbox.sh` shows the roles); neither role is the application's. Backups: [operations.md](operations.md).

## Kubernetes and EKS

The manifests are in `deploy/k8s`. Put your digest into a copy of the kustomization with an `images:` entry (kustomize matches the image name and replaces the tag or digest in both the Deployment and the migrate Job):

```yaml
# deploy/k8s/kustomization.yaml, added at the end
images:
  - name: ghcr.io/sotream/paneloom
    digest: sha256:<digest>
    # newName: <your-registry>/paneloom   # when you mirror the image
```

1. Set `PUBLIC_URL` (the Ingress host) and, if needed, `TRUST_PROXY` in `deploy/k8s/configmap.yaml` (`private` covers the usual pod networks; narrow it to your controller's pods; never `0.0.0.0/0`). Set the host in `deploy/k8s/ingress.yaml`.
2. Create the namespace and the Secret `paneloom-database`, with the keys `database-url`, `auth-token` and `secret-key`. Generate the two values; keep `secret-key`, it decrypts stored source credentials. `deploy/k8s/secret.example.yaml` shows the shape, with placeholders the service refuses.

   ```sh
   kubectl apply -f deploy/k8s/namespace.yaml
   kubectl -n paneloom create secret generic paneloom-database \
     --from-literal=database-url="postgres://paneloom:${DB_PASSWORD}@<host>:5432/paneloom" \
     --from-literal=auth-token="$(openssl rand -hex 32)" \
     --from-literal=secret-key="$(openssl rand -hex 32)"
   ```

3. Migrate first. The Job `paneloom-migrate` has a fixed name: on an upgrade delete the old one before you apply it. The kustomization has one document per object; apply the ConfigMap and then the Job alone, wait for it, and only then the rest.

   ```sh
   kubectl kustomize deploy/k8s | awk '/^---$/ { n++; next } { print > ("rendered-" n ".yaml") }'   # one file per object
   kubectl apply -f "$(grep -l '^kind: ConfigMap$' rendered-*.yaml)"
   kubectl -n paneloom delete job paneloom-migrate --ignore-not-found
   kubectl apply -f "$(grep -l '^kind: Job$' rendered-*.yaml)"
   kubectl -n paneloom wait --for=condition=complete job/paneloom-migrate --timeout=300s
   ```

   Create the Secret (step 2) before the Job: it reads `database-url` from it.
4. Then the rollout of everything else: `kubectl kustomize deploy/k8s | kubectl apply -f -`, and `kubectl -n paneloom rollout status deployment/paneloom`.
5. Ingress: the example sets no `ingressClassName` and no annotations. Set the class of your controller (ingress-nginx, or the AWS Load Balancer Controller for an ALB, with target type `ip` and the health check path annotation `/livez` or `/readyz`). The Ingress routes only the paths of the app: `/api`, `/auth`, `/assets`, `/favicon.svg`, `/index.html` and `/`. Do not route `/startupz`, `/livez` or `/readyz` from outside; they answer any `Host`, need no token and are for the kubelet.
6. Probes (already in `deploy/k8s/deployment.yaml`, port 8080): `startupProbe` `/startupz`, `livenessProbe` `/livez`, `readinessProbe` `/readyz`. The `NetworkPolicy` allows egress to the store and to the model host: adjust it to yours (a commented block shows mail and webhooks).

EKS: nothing needs IRSA, the service calls no AWS API. Graviton nodes run the same multi-arch image. Keep `terminationGracePeriodSeconds` above `SHUTDOWN_TIMEOUT`.

## ECS on Fargate

Files: `deploy/ecs/task-definition.json`, `migrate-task-definition.json`, `service.json`. Replace the account, region, subnets, security group, target group and the image digest in them.

1. Secrets Manager: three secrets, whose ARNs go in `secrets[].valueFrom` of the task definition: `DATABASE_URL`, `AUTH_TOKEN`, `SECRET_KEY` (the migrate task needs only `DATABASE_URL`). Generate the token and key with `openssl rand -hex 32`. SSM Parameter Store is also valid for `valueFrom` in AWS; `scripts/check-ecs.sh` asserts a Secrets Manager ARN for `DATABASE_URL`, so the SSM variant would be flagged by it.
   Rotating the key: `SECRET_KEY_PREVIOUS` is not in the default task definition, because an ECS secret that does not exist stops the task. For a rotation, create a secret with the old key and add this entry to `secrets[]` of the service task definition (not the migrate task), next to the new `SECRET_KEY`; remove it after `rekey` (steps in [operations.md](operations.md), "Rotating secrets"):

   ```json
   { "name": "SECRET_KEY_PREVIOUS", "valueFrom": "arn:aws:secretsmanager:REGION:ACCOUNT:secret:paneloom-secret-key-previous" }
   ```

2. Roles. The execution role (`paneloomTaskExecution` in the example) pulls the image and reads the secrets: `secretsmanager:GetSecretValue` on those ARNs, `kms:Decrypt` if a customer key encrypts them, and `repositoryCredentials` for a private GHCR package. The log group `/ecs/paneloom` must exist: `awslogs` does not create it. The service calls no AWS API, so the task role (`paneloomTask`) needs no policy unless you add one (for example for ECS Exec).
3. Register both definitions, then run the migration and wait for it before the service update:

   ```sh
   aws ecs register-task-definition --cli-input-json file://deploy/ecs/migrate-task-definition.json
   aws ecs register-task-definition --cli-input-json file://deploy/ecs/task-definition.json
   task=$(aws ecs run-task --cluster paneloom --launch-type FARGATE --task-definition paneloom-migrate \
     --network-configuration 'awsvpcConfiguration={subnets=[<subnet>],securityGroups=[<sg>],assignPublicIp=DISABLED}' \
     --query 'tasks[0].taskArn' --output text)
   aws ecs wait tasks-stopped --cluster paneloom --tasks "$task"
   aws ecs describe-tasks --cluster paneloom --tasks "$task" --query 'tasks[0].containers[0].exitCode'   # must be 0
   ```

   The migration task runs the same image with `command: ["migrate"]`.
4. Create or update the service: `aws ecs create-service --cli-input-json file://deploy/ecs/service.json`, or `aws ecs update-service --cluster paneloom --service paneloom --task-definition paneloom`.
5. The container health check is `paneloom healthcheck` (`["CMD","/nodejs/bin/node","/app/dist/cli.js","healthcheck"]`; there is no curl in the image). `stopTimeout` (45) stays above `SHUTDOWN_TIMEOUT` (30).
6. ALB: a target group of type `ip`, protocol HTTP, port 8080, health check path `/readyz` (a task with a broken store takes no traffic; it runs a store query per call, so keep the interval at 15 seconds or more, and when the store is down every target is unhealthy) or `/livez`. `healthCheckGracePeriodSeconds` is 60 in `service.json`. The listener rules route only the app paths listed in the Kubernetes section; the load balancer, not the public, calls the health check. `PUBLIC_URL` must equal the ALB's host, and `TRUST_PROXY` must name the ALB's subnets, since the ALB sets `X-Forwarded-For`.
7. Graviton: set `runtimePlatform.cpuArchitecture` to `ARM64` in both definitions; the image is multi-arch. `scripts/check-ecs.sh` stays green with that edit.

## Compose on one host

`deploy/compose.yaml` builds the image. To run a published or pushed image instead, add an override file that replaces `build` with an `image` reference by digest (`!reset` needs Docker Compose 2.24 or newer):

```yaml
# deploy/compose.image.yaml, not committed
services:
  app:
    build: !reset null
    image: ghcr.io/sotream/paneloom@sha256:<digest>
```

```sh
[ -f deploy/.env ] || (umask 077; printf 'PANELOOM_AUTH_TOKEN=%s\nPANELOOM_SECRET_KEY=%s\nPANELOOM_DB_PASSWORD=%s\nPANELOOM_SANDBOX_WRITER_PASSWORD=%s\nPANELOOM_SANDBOX_READER_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" > deploy/.env)
docker compose -f deploy/compose.yaml -f deploy/compose.image.yaml up -d --wait
```

`PANELOOM_AUTH_TOKEN`, `PANELOOM_SECRET_KEY` and the three database passwords are generated once and kept in `deploy/.env` (ignored by git); they are not written in a committed file. Set `PANELOOM_PUBLIC_URL` when you open the app by another name than `127.0.0.1` or `localhost`. Compose, with `AUTO_MIGRATE: "true"`, is the one setup where the service migrates itself; the database passwords are required too, with no default. An older install keeps its old passwords in the volume: put them in `deploy/.env`, or use `ALTER ROLE`. See [../deploy/README.md](../deploy/README.md).

## Upgrade and rollback

[upgrade.md](upgrade.md): migrate first, then roll out the new digest; rollback is the previous digest, and migrations are forward-only, so read the notes of the release before you move.
