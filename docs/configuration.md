# Configuration

Paneloom reads configuration only from environment variables and validates them at start. An empty
variable counts as unset; unknown variables are ignored. On any problem the command exits with code 1
and prints `paneloom: invalid configuration` followed by one line per problem on stderr.

| Variable | Secret | Required | Default | Valid values |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | yes | for `serve` and `migrate` | none | `postgres://` or `postgresql://` URL with a host (or a `host` query parameter for a unix socket) |
| `DATABASE_URL_FILE` | yes (path) | alternative to `DATABASE_URL` | none | path of a file containing the URL; surrounding whitespace is trimmed |
| `PORT` | no | no | `8080` | integer 1 to 65535 |
| `SHUTDOWN_TIMEOUT` | no | no | `30` | integer seconds, 1 to 600 |
| `LOG_LEVEL` | no | no | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |
| `AUTO_MIGRATE` | no | no | `false` | exactly `true` or `false` |

## Secrets from files

Every secret variable `NAME` is also accepted as `NAME_FILE`, the path of a file with the value (for
Kubernetes Secret mounts and ECS secrets). Setting both is an error. A missing, unreadable, directory
or empty file is an error that names the variable and path, never the contents.

## Per command

`serve` validates all variables, `migrate` validates `DATABASE_URL` and `LOG_LEVEL`, and
`healthcheck` validates only `PORT`.

## Migrations

`paneloom migrate` applies pending SQL migrations. Migrations are forward-only: fix a bad one with a
new migration. `AUTO_MIGRATE=true` makes `serve` do the same at start and exists for the Compose quick
start only.
