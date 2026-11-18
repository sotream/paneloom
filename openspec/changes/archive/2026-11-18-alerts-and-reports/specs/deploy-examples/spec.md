## ADDED Requirements

### Requirement: The network example allows the mail and webhook egress as a commented choice

`deploy/k8s/networkpolicy.yaml` SHALL keep its egress rules as they are and SHALL gain a commented block that shows, with documentation addresses (`192.0.2.0/24`, port 587 and 443), how to allow the SMTP relay and the webhook receivers' network, with a sentence that the host allowlist of the service is the first control and the network policy is the second. No credential, real host or real address SHALL be in the example. `kubeconform` and `kube-linter` SHALL pass on the manifests unchanged.

#### Scenario: The manifests stay valid

- **WHEN** the manifest checks of CI run
- **THEN** they pass, the active egress rules are the ones of before, and the commented block holds only documentation addresses
