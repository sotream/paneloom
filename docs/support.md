# Support policy

These are intentions of a project with one maintainer, not promises. Paneloom has no release yet.

## What is supported

Before the first release, only the latest commit of `main`. Older commits get no fixes. After a first release the maintainer will decide which versions are supported and say so here and in [SECURITY.md](../SECURITY.md); until then, nothing else is.

## What is tested

The tests and CI cover these versions, and nothing outside them is promised:

- Node.js 26 (`.nvmrc`, the build image and the runtime image).
- PostgreSQL 19 for the internal store, the CSV sandbox and the test data sources (`deploy/compose.yaml`, the CI file).
- Docker Engine 26 or newer for the Compose store upgrade (`scripts/upgrade-store.sh`, volume subpath).
- MySQL 8.4 LTS, MariaDB 11.8 LTS and MariaDB 10.11 LTS as data sources (the digest-pinned servers of `packages/data/test/images/compose.yaml`; the `data` job runs the adapter's tests, the conformance suite included, against all three, and the `integration` job runs the API tests against MySQL 8.4 and MariaDB 11.8). MySQL 8.0 reached end of life and is not supported. A MySQL or MariaDB older than 8.4 and 10.11 is not refused, and is not promised. Other servers that speak the MySQL protocol (TiDB, Vitess and PlanetScale, SingleStore, Aurora, Percona Server) are not tested and not promised.
- Joins: a source can join only along foreign-key constraints that its database declares and that the service's role can read; a source with none has no joins, and a CSV source has none. Joins are tested on the PostgreSQL version above for test sources, and MySQL and MariaDB sources (InnoDB tables; MyISAM has no foreign keys) join with the same tested versions as their adapter. The index hint and the suggested SQL are advice that the service never runs. A rollback to a release before joins needs the backup when a dashboard uses joins ([upgrade.md](upgrade.md)).
- The container image on `linux/amd64` and `linux/arm64` (both build in CI; the amd64 image is scanned and smoke-tested).
- Alerts and reports: SMTP email and a signed HTTPS webhook, tested against in-process stand-in servers (an SMTP server and a TLS server with a runtime certificate), not against a particular mail provider or webhook service. The mail relay's own security and deliverability are yours.
- OpenID Connect against the in-process test issuer and against Keycloak 26.8.1 (see [security.md](security.md)). No other provider is tested.

## What is not promised

- Response times, a release cadence or long-term branches.
- Support for a modified build, a changed image or a deployment that is not one of the examples in `deploy/`.
- Identity providers other than the ones named in [security.md](security.md) as tested.
- A mail provider, a chat service or any other receiver of a webhook: the request is a plain signed POST; what a receiver makes of it is not tested here.
- Model quality: the output of a model is validated, not guaranteed to be useful. See [model.md](model.md).

## How a fix reaches you

A fix is merged to `main` through a pull request. Dependency updates arrive the same way, after CI passes. Until a release exists, you take a fix by updating to the latest commit of `main` and following [upgrade.md](upgrade.md).

## Where to ask and where to report

- A question or a bug that is not a vulnerability: an issue in the repository, using the forms.
- A vulnerability: never an issue; follow [SECURITY.md](../SECURITY.md).
