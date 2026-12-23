# Security policy

## Supported versions

The newest release and the latest commit of `main` are supported; a fix goes to `main` and into the next release. See [`docs/support.md`](docs/support.md) for what is tested and what is not promised.

## Reporting a vulnerability

Do not open a public issue, pull request or discussion for a vulnerability.

Use GitHub private vulnerability reporting: open the repository's "Security" tab and choose "Report a vulnerability".
If that option is not shown to you, open an issue that says only that you need a private channel, with no details,
and a maintainer will arrange one.

Please include:

- what you found and which part it touches (the app, the HTTP API, the container image, the deploy examples, the docs);
- the version or commit, and how you run Paneloom (Compose, Kubernetes, bare image);
- steps to reproduce, or a proof of concept that does not touch data that is not yours;
- what an attacker gains.

Never include real credentials, real connection URLs or customer data in a report.

## What to expect

These are intentions, not guarantees. A maintainer aims to acknowledge a report within a few days, to tell you
whether it is accepted, and to fix confirmed problems in order of severity. We will credit you in the fix unless
you prefer not to be named. Please give us a reasonable time to fix a problem before you disclose it.

## Scope

In scope: a way to write to a connected data source; a way around the validation of model output; leaking a source
credential, the access token or sample values; cross-site scripting in the app; server-side request forgery;
authentication bypass; a vulnerability in the image or the deploy examples that we ship.

Out of scope: findings that need a malicious administrator (an administrator can connect sources and change every setting);
denial of service by sending a very large amount of traffic; missing features that are listed as known gaps in
[`docs/threat-model.md`](docs/threat-model.md) (for example the single shared token in `token` mode); problems in
third-party software that is not part of this repository, which you should report to its authors.

How Paneloom protects your data is described in [`docs/security.md`](docs/security.md).
