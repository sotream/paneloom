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
| `AUTH_TOKEN` | yes | for `serve` | none | 16 to 256 printable ASCII characters, no whitespace; also as `AUTH_TOKEN_FILE`; generate with `openssl rand -hex 32` |
| `SECRET_KEY` | yes | for `serve` | none | 64 hex characters, or base64 of exactly 32 bytes; also as `SECRET_KEY_FILE`; encrypts stored source credentials, so keep it and do not change it while sources exist |
| `SANDBOX_WRITER_URL` | yes | no | none | `postgres://` URL of the sandbox database, a role that may create schemas; also as `SANDBOX_WRITER_URL_FILE`; set together with the reader URL or not at all (CSV upload is off without them); not the internal store |
| `SANDBOX_READER_URL` | yes | no | none | same database, another role that only reads; also as `SANDBOX_READER_URL_FILE` |
| `QUERY_TIMEOUT` | no | no | `15` | integer seconds, 1 to 300; limit of one widget query |
| `QUERY_MAX_ROWS` | no | no | `10000` | integer, 1 to 100000; rows returned by one widget query |
| `STATIC_DIR` | no | no | `<install>/public` when it exists (`/app/public` in the image) | path of the built app to serve at `/`; must be an existing directory |

## Secrets from files

Every secret variable `NAME` is also accepted as `NAME_FILE`, the path of a file with the value (for
Kubernetes Secret mounts and ECS secrets). Setting both is an error. A missing, unreadable, directory
or empty file is an error that names the variable and path, never the contents.

## Per command

`serve` validates all variables (including the model variables of `docs/model.md`), `migrate` validates `DATABASE_URL` and `LOG_LEVEL`, and
`healthcheck` validates only `PORT`.

## Migrations

`paneloom migrate` applies pending SQL migrations. Migrations are forward-only: fix a bad one with a
new migration. `AUTO_MIGRATE=true` makes `serve` do the same at start and exists for the Compose quick
start only.
