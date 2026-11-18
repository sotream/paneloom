# Documentation

| Document | What it is |
| --- | --- |
| [install.md](install.md) | Requirements and ways to run Paneloom: Compose, Kubernetes, ECS, the bare image; first sign-in |
| [configuration.md](configuration.md) | Every environment variable, its default and valid values |
| [operations.md](operations.md) | Probes, logs, migrations, backup and restore, replicas, limits, metrics, alerts and runbook, rotating secrets |
| [deploy-guide.md](deploy-guide.md) | Build, push, verify and deploy the image: Kubernetes and EKS, ECS on Fargate, Compose, PostgreSQL |
| [upgrade.md](upgrade.md) | Moving to a new version, migration order, rollback |
| [architecture.md](architecture.md) | How Paneloom works: the parts, a chat turn and a widget run with real examples, what each part sees |
| [security.md](security.md) | The security model for people who use and run Paneloom |
| [threat-model.md](threat-model.md) | Threats, the control against each and the test that shows it |
| [api.md](api.md) | The HTTP API under `/api/v1` |
| [ui.md](ui.md) | The app: screens, states, theme, serving rules |
| [model.md](model.md) | The model layer: providers, Ollama, prompts, generation, egress |
| [data-sources.md](data-sources.md) | Reading a source read-only, `QuerySpec`, CSV loading, writing an adapter |
| [catalog.md](catalog.md) | The component catalog and the dashboard description |
| [design-system.md](design-system.md) | The React components: Button, IconButton, ShowQuery, WidgetShell |
| [extending.md](extending.md) | The stable extension points: provider, connector, component |
| [support.md](support.md) | What is supported, what is tested and what is not promised |
| [ci-gates.md](ci-gates.md) | The required CI checks and the owner steps to protect `main` |
| [go-live.md](go-live.md) | The gates before production and the evidence each one needs |
| [release-checklist.md](release-checklist.md) | What is done and what is open before the repository is opened |
| [spec.md](spec.md) | The technical specification and the task groups |

The root has [README.md](../README.md), [CHANGELOG.md](../CHANGELOG.md), [SECURITY.md](../SECURITY.md), [CONTRIBUTING.md](../CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md). Deployment examples are in [deploy/README.md](../deploy/README.md).

Design — dokiart ([dokiart.com](https://dokiart.com)) · Engineering — [Andrii Prisniak](https://www.linkedin.com/in/andrii-prisniak/)
