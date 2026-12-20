## ADDED Requirements

### Requirement: The previous key is optional in every example

The Compose file SHALL pass `SECRET_KEY_PREVIOUS: ${PANELOOM_SECRET_KEY_PREVIOUS:-}` (empty means unset, no default value), the Kubernetes Deployment a `secretKeyRef` on the key `secret-key-previous` with `optional: true`. The ECS task definition SHALL NOT list it by default; `docs/deploy-guide.md` SHALL say to add a `secrets[]` entry during a rotation. No example SHALL hold a key value.

#### Scenario: Unset

- **WHEN** `docker compose -f deploy/compose.yaml config -q` runs without `PANELOOM_SECRET_KEY_PREVIOUS`
- **THEN** it exits `0`

#### Scenario: Kubernetes optional

- **WHEN** `deploy/k8s/deployment.yaml` is read
- **THEN** `SECRET_KEY_PREVIOUS` is a `secretKeyRef` with `optional: true`, and kubeconform passes
