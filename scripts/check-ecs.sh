#!/usr/bin/env bash
# Asserts the security and timing properties of the ECS examples. Exits non-zero on the first violation.
set -euo pipefail

dir="${1:-$(dirname "$0")/../deploy/ecs}"
task="$dir/task-definition.json"
migrate="$dir/migrate-task-definition.json"
service="$dir/service.json"

check() { # description, file, jq expression that must output true
  if [ "$(jq -r "$3" "$2")" != "true" ]; then
    echo "ECS check failed: $1 ($2)" >&2
    exit 1
  fi
}

c='.containerDefinitions[0]'
check "Fargate" "$task" '.requiresCompatibilities == ["FARGATE"]'
check "awsvpc" "$task" '.networkMode == "awsvpc"'
check "one essential container" "$task" "(.containerDefinitions | length) == 1 and $c.essential == true"
check "read-only root filesystem" "$task" "$c.readonlyRootFilesystem == true"
check "user 65532" "$task" "$c.user == \"65532\""
check "init process" "$task" "$c.linuxParameters.initProcessEnabled == true"
check "drop ALL capabilities" "$task" "$c.linuxParameters.capabilities.drop == [\"ALL\"]"
check "port 8080" "$task" "[$c.portMappings[].containerPort] | contains([8080])"
check "stopTimeout above SHUTDOWN_TIMEOUT" "$task" \
  "($c.environment[] | select(.name == \"SHUTDOWN_TIMEOUT\") | .value | tonumber) as \$t | $c.stopTimeout > \$t and $c.stopTimeout <= 120"
check "DATABASE_URL from Secrets Manager" "$task" \
  "[$c.secrets[] | select(.name == \"DATABASE_URL\") | .valueFrom | startswith(\"arn:aws:secretsmanager:\")] == [true]"
check "awslogs" "$task" "$c.logConfiguration.logDriver == \"awslogs\""
check "health check" "$task" "$c.healthCheck.command == [\"CMD\", \"/nodejs/bin/node\", \"/app/dist/cli.js\", \"healthcheck\"]"
check "no credential in environment" "$task" "[$c.environment[] | select(.name != \"PUBLIC_URL\" and (.name | test(\"URL|PASSWORD|SECRET|TOKEN|KEY\")))] == []"

check "migrate command" "$migrate" "$c.command == [\"migrate\"]"
check "migrate has no ports" "$migrate" "$c | has(\"portMappings\") | not"
check "migrate has no health check" "$migrate" "$c | has(\"healthCheck\") | not"
if [ "$(jq -r "$c.image" "$task")" != "$(jq -r "$c.image" "$migrate")" ]; then
  echo "ECS check failed: migrate task uses a different image" >&2
  exit 1
fi

check "circuit breaker" "$service" '.deploymentConfiguration.deploymentCircuitBreaker == {"enable": true, "rollback": true}'
check "minimumHealthyPercent" "$service" '.deploymentConfiguration.minimumHealthyPercent == 100'
check "maximumPercent" "$service" '.deploymentConfiguration.maximumPercent == 200'
check "health check grace period" "$service" '.healthCheckGracePeriodSeconds >= 60'
echo "ECS checks passed"
