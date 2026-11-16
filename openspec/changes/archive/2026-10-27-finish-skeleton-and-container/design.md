## Context

Run 1 stopped on budget after four rounds. The hidden tests report only counts and group names, so the builder cannot see which scenarios fail. The remedy is to run every scenario of the original specification yourself, scenario by scenario, using Docker and PostgreSQL where the scenario needs them, and fix what does not hold.

## Decisions

1. Method: walk the ten spec files of `add-skeleton-and-container` in order. For each scenario run the real command (build the image, `docker run` with the stated flags, spawn the CLI, render the manifests with `kubectl kustomize`) and compare the result with the text of the scenario, including exact status codes, bodies, headers, log field names, exit codes and time windows. Do not infer from code.
2. Keep fixes inside the original design; no new behaviour.
3. Reviewer finding A (deploy): the default kube-linter checks include `no-anti-affinity`. The Deployment has two or more replicas, so add a preferred `podAntiAffinity` on hostname to the Deployment in `deploy/k8s/` (keep `topologySpreadConstraints`). Do not exclude the check. Keep the four security checks active in `.kube-linter.yaml`.
4. Reviewer finding B (lifecycle): on `SIGTERM` the service must not reset a connection whose request has been accepted but not yet counted. Do not call `closeAllConnections()` merely because the in-flight counter is zero. Close idle connections only (`closeIdleConnections()`), let every connection that has started a request finish and be answered in full, and force-close the rest only when `SHUTDOWN_TIMEOUT` expires.
5. Visible tests: every fix gets a visible test in the product's own suite. The number of test files and tests must not decrease.

## Risks / Trade-offs

Closing only idle connections lengthens shutdown when a client keeps a connection open without sending a request: it is closed at the timeout. Acceptable and stated in the original change.

## Open questions

None.
