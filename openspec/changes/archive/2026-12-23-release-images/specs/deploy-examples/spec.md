## ADDED Requirements

### Requirement: README links the deploy guide

`deploy/README.md` SHALL link `docs/deploy-guide.md` near its top and SHALL keep saying that the image reference in `k8s/` and `ecs/` is a placeholder until the first release. `docs/README.md` SHALL list the guide.

#### Scenario: Links

- **WHEN** the relative links of `deploy/README.md` and `docs/README.md` are resolved
- **THEN** the guide is among them and the target exists
