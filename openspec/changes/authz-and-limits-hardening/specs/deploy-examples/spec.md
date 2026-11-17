## MODIFIED Requirements

### Requirement: Kubernetes manifests

`deploy/k8s/kustomization.yaml` SHALL render with `kubectl kustomize deploy/k8s` (or `kustomize build`) to valid Kubernetes manifests that include:

- a `Deployment` with at least 2 replicas, rolling update with `maxUnavailable: 0`, pod `securityContext` (`runAsNonRoot: true`, `runAsUser: 65532`, `runAsGroup: 65532`, `fsGroup: 65532`, `seccompProfile.type: RuntimeDefault`), container `securityContext` (`allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, `capabilities.drop: [ALL]`), `automountServiceAccountToken: false`, an `emptyDir` mounted at `/tmp`, `requests` and `limits` for `cpu` and `memory`, `topologySpreadConstraints` over `kubernetes.io/hostname` and `topology.kubernetes.io/zone`, `terminationGracePeriodSeconds` greater than the `SHUTDOWN_TIMEOUT` it sets, HTTP `startupProbe` on `/startupz`, `livenessProbe` on `/livez`, `readinessProbe` on `/readyz` (port `8080`), and `DATABASE_URL_FILE` pointing to a mounted Secret file;
- a `Service` (port 80 to named container port `http` 8080), an `Ingress`, a `HorizontalPodAutoscaler` (`autoscaling/v2`), a `PodDisruptionBudget` (`policy/v1`), a migration `Job`, and a `ConfigMap` that sets `TRUST_PROXY` to a valid list of proxies (with a comment that says why: behind the Ingress every client has the proxy's address unless it is trusted for `x-forwarded-for`);
- a `NetworkPolicy` that selects the application pods and the migration Job pods, allows ingress only to port `8080`, and allows egress only to DNS and to the PostgreSQL port `5432`;
- a migration `Job` that runs the same image with `args: ["migrate"]`, the same security contexts, `restartPolicy: Never` or `OnFailure`, `backoffLimit` and `ttlSecondsAfterFinished` set.

An example Secret SHALL be provided as `deploy/k8s/secret.example.yaml`, with a fake value, and SHALL NOT be listed in `kustomization.yaml` resources.

#### Scenario: Renders

- **WHEN** `kubectl kustomize deploy/k8s` is run
- **THEN** it exits `0` and the output contains one object each of kinds `Deployment`, `Service`, `Ingress`, `HorizontalPodAutoscaler`, `PodDisruptionBudget`, `NetworkPolicy`, `Job`, `ConfigMap` and no `Secret`

#### Scenario: Schema validation

- **WHEN** the rendered output and `deploy/k8s/secret.example.yaml` are checked with `kubeconform -strict -summary -kubernetes-version 1.33.0`
- **THEN** it exits `0` with no invalid and no error resource

#### Scenario: Proxy trusted

- **WHEN** the `ConfigMap` is read
- **THEN** `TRUST_PROXY` is set and `parseTrustProxy` accepts it

#### Scenario: Lint

- **WHEN** `kube-linter lint` is run on the rendered output with the repository's configuration
- **THEN** it exits `0`

#### Scenario: Restricted pod security

- **WHEN** the rendered `Deployment` and `Job` pod specs are read
- **THEN** every container has `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, `readOnlyRootFilesystem: true`, no `privileged`, no `hostNetwork`, no `hostPath` volume, and the pod has `runAsNonRoot: true` and `seccompProfile.type: RuntimeDefault` (the `restricted` Pod Security Standard)

#### Scenario: Probes and timing

- **WHEN** the rendered `Deployment` is read
- **THEN** the three probes use `httpGet` on port `8080` with paths `/startupz`, `/livez`, `/readyz`, the startup probe allows at least 60 seconds in total (`failureThreshold * periodSeconds`), and `terminationGracePeriodSeconds` is at least `SHUTDOWN_TIMEOUT + 10`

#### Scenario: Migrations are a Job, not automatic

- **WHEN** the rendered `ConfigMap` and `Deployment` are read
- **THEN** `AUTO_MIGRATE` is `false` or not set, and the `Job` has `args: ["migrate"]`

#### Scenario: Secret is mounted as a file

- **WHEN** the rendered `Deployment` is read
- **THEN** it sets `DATABASE_URL_FILE` to a path inside a volume mounted from a `Secret`, and sets no `DATABASE_URL` literal

#### Scenario: Egress is closed

- **WHEN** the rendered `NetworkPolicy` is read
- **THEN** `policyTypes` contains `Ingress` and `Egress`, and every egress rule targets either port `53` (UDP and TCP) or port `5432`
