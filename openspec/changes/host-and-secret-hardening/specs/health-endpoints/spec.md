## ADDED Requirements

### Requirement: The probes ignore the Host header

`GET` and `HEAD` of `/livez`, `/readyz` and `/startupz` SHALL answer as before whatever the `Host` header is, because an orchestrator calls a pod by its IP address. They are not exempt from anything else: they stay unauthenticated, and the deployment examples keep them off the public Ingress.

#### Scenario: A probe by pod IP

- **WHEN** `GET /readyz` is sent with `Host: 10.1.2.3:8080` to a ready service with `PUBLIC_URL` unset
- **THEN** the answer is `200`
