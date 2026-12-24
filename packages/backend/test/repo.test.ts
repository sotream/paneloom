import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse, parseAllDocuments } from "yaml";
import { ENV_VARS, loadConfig } from "../src/config.js";
import { parseTrustProxy } from "../src/limits/address.js";

const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const json = (p: string) => JSON.parse(read(p));
const yaml = (p: string) => parse(read(p));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const PACKAGES = ["catalog", "design-system", "backend", "frontend", "evals", "data", "model", "storybook"];

describe("workspace", () => {
  it("has exactly the eight packages, correctly named", () => {
    expect(readdirSync(join(root, "packages")).sort()).toEqual([...PACKAGES].sort());
    for (const p of PACKAGES) {
      const pkg = json(`packages/${p}/package.json`);
      expect(pkg).toMatchObject({ name: `@paneloom/${p}`, private: true, type: "module" });
      // storybook has no build script on purpose: `pnpm build` skips it; it has `build-storybook` instead.
      for (const s of p === "storybook" ? ["lint", "typecheck", "test"] : ["lint", "typecheck", "test", "build"]) expect(pkg.scripts[s], `${p}:${s}`).toBeTruthy();
      expect(json(`packages/${p}/tsconfig.json`).extends).toBe("../../tsconfig.base.json");
    }
  });

  it("integration tests compile the CLI first, so they run on a fresh checkout", () => {
    expect(json("packages/backend/package.json").scripts["test:integration"]).toMatch(/^tsc -p tsconfig\.build\.json && /);
  });

  it("root manifest", () => {
    const pkg = json("package.json");
    expect(pkg.private).toBe(true);
    expect(pkg.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+/);
    expect(pkg.engines.node).toBe(">=26");
    for (const s of ["lint", "typecheck", "test", "test:integration", "build", "check"]) {
      expect(pkg.scripts[s], s).toBeTruthy();
    }
    expect(read(".nvmrc").trim()).toBe("26");
    expect(read(".npmrc")).toContain("engine-strict=true");
    expect(read(".npmrc")).toContain("save-exact=true");
    expect(read("pnpm-workspace.yaml")).toContain("packages/*");
    expect(existsSync(join(root, "pnpm-lock.yaml"))).toBe(true);
  });

  it("tsconfig base is strict", () => {
    const base = json("tsconfig.base.json").compilerOptions;
    expect(base.strict).toBe(true);
    expect(base.noUncheckedIndexedAccess).toBe(true);
  });

  it("uses exact versions and only the specified workspace edges", () => {
    const edges: string[] = [];
    for (const dir of ["", ...PACKAGES.map((p) => `packages/${p}/`)]) {
      const pkg = json(`${dir}package.json`);
      for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
        for (const [name, v] of Object.entries<string>(pkg[field] ?? {})) {
          if (v === "workspace:*") edges.push(`${pkg.name} -> ${name}`);
          else expect(v, `${pkg.name}:${name}`).toMatch(/^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$/);
        }
      }
    }
    expect(edges.sort()).toEqual([
      "@paneloom/backend -> @paneloom/catalog",
      "@paneloom/backend -> @paneloom/data",
      "@paneloom/backend -> @paneloom/model",
      "@paneloom/data -> @paneloom/catalog",
      "@paneloom/design-system -> @paneloom/catalog",
      "@paneloom/evals -> @paneloom/catalog",
      "@paneloom/evals -> @paneloom/data",
      "@paneloom/evals -> @paneloom/model",
      "@paneloom/frontend -> @paneloom/catalog",
      "@paneloom/frontend -> @paneloom/design-system",
      "@paneloom/model -> @paneloom/catalog",
      "@paneloom/storybook -> @paneloom/catalog",
      "@paneloom/storybook -> @paneloom/design-system",
    ]);
  });

  it("no package depends on an analytics, tracking or error-reporting SDK", () => {
    const sdk = /sentry|bugsnag|rollbar|datadog|dd-trace|newrelic|posthog|mixpanel|amplitude|segment|fullstory|logrocket|hotjar|google-analytics|gtag|plausible|applicationinsights|honeybadger|raygun|airbrake|elastic-apm|statsig|launchdarkly/i;
    const manifests = ["package.json", ...PACKAGES.map((p) => `packages/${p}/package.json`)];
    for (const f of manifests)
      for (const k of ["dependencies", "devDependencies", "optionalDependencies"])
        for (const name of Object.keys(json(f)[k] ?? {})) expect(name, `${f} ${k}`).not.toMatch(sdk);
  });

  it("does not bypass the release-age policy", () => {
    expect(read("pnpm-workspace.yaml")).not.toContain("minimumReleaseAgeExclude");
  });

  // audit L17: the policy is written down, so a pnpm default change or a `0` cannot weaken it unnoticed
  it("sets a release age of at least one day, and Dependabot waits before it proposes a version", () => {
    expect(yaml("pnpm-workspace.yaml").minimumReleaseAge, "minimumReleaseAge (minutes)").toBeGreaterThanOrEqual(1440);
    const updates = yaml(".github/dependabot.yml").updates as Any[];
    expect(updates.map((u) => u["package-ecosystem"]).sort()).toEqual(["docker", "docker-compose", "docker-compose", "github-actions", "npm"]);
    for (const u of updates) expect(u.cooldown?.["default-days"], `cooldown of ${u["package-ecosystem"]}`).toBeGreaterThanOrEqual(7);
  });
});

// audit L15: the job token must not stay in the clone while a pull request's code runs
describe("CI credentials", () => {
  const workflows = readdirSync(join(root, ".github/workflows")).filter((f) => /\.ya?ml$/.test(f));
  it.each(workflows)("%s keeps GITHUB_TOKEN out of the clone", (file) => {
    const text = read(`.github/workflows/${file}`);
    // no token in a remote URL (it would be written to .git/config)
    expect(text).not.toMatch(/https?:\/\/[^\s"']*\$\{\{\s*secrets\./);
    expect(text).not.toMatch(/x-access-token:\$\{\{/);
    // a git command that talks to the remote passes the token as a header of that command only
    for (const line of text.split("\n").filter((l) => /\bgit\b.*\b(clone|fetch|pull|push|ls-remote)\b/.test(l) && !l.trim().startsWith("#")))
      expect(line, line).toContain('-c "http.https://github.com/.extraheader=$auth"');
    expect(text).not.toMatch(/\bgit\b.*\bpush\b/);
    expect(text).not.toMatch(/git config[^\n]*(extraheader|credential)/);
    // and a checkout action, if one is ever used, does not persist it
    const doc = parse(text) as Any;
    for (const job of Object.values<Any>(doc.jobs ?? {}))
      for (const step of job.steps ?? [])
        if (typeof step.uses === "string" && step.uses.startsWith("actions/checkout")) expect(step.with?.["persist-credentials"], "persist-credentials").toBe(false);
  });
});

/** Lines of a workflow that push or name the `latest` tag (or pass `--latest`) without the computed condition `"$LATEST" = true`. */
const unguardedLatest = (workflow: string) =>
  workflow.split("\n").filter((l) => /(:|, |--)latest\b(?!=false)/.test(l) && !l.includes('"$LATEST" = true'));

describe("release workflow", () => {
  const text = read(".github/workflows/release.yaml");
  const wf = yaml(".github/workflows/release.yaml");
  it("runs on a v tag and a manual run only, one run at a time, never cancelled", () => {
    expect(Object.keys(wf.on).sort()).toEqual(["push", "workflow_dispatch"]);
    expect(wf.on.push).toEqual({ tags: ["v*"] });
    expect(Object.keys(wf.on.workflow_dispatch.inputs).sort()).toEqual(["publish", "tag"]);
    expect(wf.on.workflow_dispatch.inputs.publish.default).toBe(false);
    expect(wf.concurrency["cancel-in-progress"]).toBe(false);
    expect(wf.permissions).toEqual({ contents: "read" });
  });
  it("gives each job the least permission, and the write rights to one job each", () => {
    expect(Object.keys(wf.jobs)).toEqual(["preflight", "publish", "release"]);
    expect(wf.jobs.preflight.permissions).toEqual({ contents: "read" });
    expect(wf.jobs.publish.permissions).toEqual({ contents: "read", packages: "write", "id-token": "write" });
    expect(wf.jobs.release.permissions).toEqual({ contents: "write" });
  });
  it("pins every action by sha and every image by digest, and has no third-party action or secret", () => {
    for (const m of text.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) expect(m[1], m[1]).toMatch(/^actions\/(upload|download)-artifact@[0-9a-f]{40}$/);
    for (const m of text.matchAll(/^\s+(?:REGISTRY|BUILDKIT|COSIGN|BINFMT|HADOLINT|TRIVY)_IMAGE:\s*(\S+)/gm)) expect(m[1], m[1]).toMatch(/@sha256:[0-9a-f]{64}$/);
    for (const m of text.matchAll(/(?<![-\w])secrets\.([A-Za-z_]+)/g)) expect(m[1]).toBe("GITHUB_TOKEN");
    for (const bad of ["docker/login-action", "docker/build-push-action", "actions/checkout", "actions/cache", "continue-on-error", "|| true", "pull_request", "workflow_run", "issue_comment"])
      expect(text, bad).not.toContain(bad);
  });
  it("has no placeholder left and pins exact tags beside the digests", () => {
    expect(text).not.toMatch(/sha256:0{64}|@0{40}/);
    expect(text).toMatch(/REGISTRY_IMAGE: registry:\d+\.\d+\.\d+@sha256:/);
    expect(text).toMatch(/BUILDKIT_IMAGE: moby\/buildkit:v\d+\.\d+\.\d+@sha256:/);
    expect(text).toMatch(/COSIGN_IMAGE: ghcr\.io\/sigstore\/cosign\/cosign:v3\.\d+\.\d+@sha256:/);
  });
  it("logs in to GHCR only after the checks, and only when it publishes", () => {
    const names: string[] = wf.jobs.publish.steps.map((st: Any) => String(st.name));
    const at = (re: RegExp) => names.findIndex((n) => re.test(n));
    expect(at(/Log in to GHCR/)).toBeGreaterThan(at(/Check each platform/));
    expect(at(/Log in to GHCR/)).toBeGreaterThan(at(/Keep the bills of materials/));
    for (const st of wf.jobs.publish.steps.slice(at(/Log in to GHCR/))) expect(String(st.if), st.name).toContain("github.event.inputs.publish == 'true'");
    expect(text.indexOf("docker login")).toBeGreaterThan(text.indexOf("scripts/smoke-image.sh"));
    expect(text).not.toContain("--push --tag ghcr.io");
  });
  it("pulls each platform by its own digest: the runner keeps one image per digest, so the index digest cannot be pulled twice", () => {
    const check = String(wf.jobs.publish.steps.find((st: Any) => /Check each platform/.test(String(st.name))).run);
    expect(check).toContain('d="$(cat "platform-$p.digest")"');
    expect(check.match(/docker (?:pull|tag) .*/g)).toEqual([
      'docker pull --quiet --platform "linux/$p" "$LOCAL_IMAGE@$d"',
      'docker tag "$LOCAL_IMAGE@$d" "paneloom:release-$p"',
    ]);
    expect(check).not.toContain("candidate.digest");
  });
  it("attests the provenance as the SLSA version it asks BuildKit for, and the guide names the same type", () => {
    expect(text).toContain("--provenance=mode=max,version=v1 ");
    expect(wf.env.PROVENANCE_TYPE).toBe("slsaprovenance1");
    expect(text).toContain(".SLSA | select(.buildDefinition and .runDetails)");
    expect(read("docs/deploy-guide.md")).toContain("for type in spdxjson slsaprovenance1; do");
    expect(read("docs/deploy-guide.md")).not.toContain("slsaprovenance02");
  });
  it("pushes and names `latest` only under the computed condition (stable and highest), never unconditionally", () => {
    expect(unguardedLatest(text)).toEqual([]);
    expect(text.match(/"\$LATEST" = true/g)?.length).toBe(3); // the tag, the release notes, the release flag
    expect(text).toContain("--prerelease --latest=false"); // a prerelease gets only its exact tag
  });
  it("the latest matcher flags an unconditional push", () => {
    expect(unguardedLatest('run: docker buildx imagetools create --tag "$IMAGE:latest" "$IMAGE@$digest"')).toHaveLength(1);
    expect(unguardedLatest('tags="$tags, latest"')).toHaveLength(1);
    expect(unguardedLatest('gh release create "$TAG" --latest')).toHaveLength(1);
    expect(unguardedLatest('if [ "$LATEST" = true ]; then docker buildx imagetools create --tag "$IMAGE:latest" "$IMAGE@$digest"; fi')).toEqual([]);
    expect(unguardedLatest("latest_of_line: ${{ steps.pf.outputs.latest_of_line }}")).toEqual([]);
  });
  it("lets the preflight script fail the run while a placeholder digest or sha is left", () => {
    expect(statSync(join(root, "scripts/release-preflight.sh")).mode & 0o111).not.toBe(0);
    expect(JSON.stringify(wf.jobs.preflight.steps)).toContain("scripts/release-preflight.sh");
  });
});

describe("configuration docs", () => {
  it("documents every variable of the schema", () => {
    const doc = read("docs/configuration.md");
    for (const v of ENV_VARS) expect(doc).toContain(v);
  });
  it("gives defaults, valid values and the _FILE form", () => {
    const doc = read("docs/configuration.md");
    const about = (name: string) => doc.split("\n").filter((l) => new RegExp(`(?<![A-Z_])${name}(?![A-Z_])`).test(l)).join("\n");
    expect(about("PORT")).toMatch(/8080/);
    expect(about("SHUTDOWN_TIMEOUT")).toMatch(/\b30\b/);
    expect(about("SHUTDOWN_TIMEOUT")).toMatch(/\b600\b/);
    expect(about("LOG_LEVEL")).toMatch(/\binfo\b/);
    for (const l of ["fatal", "error", "warn", "info", "debug", "trace", "silent"]) expect(doc).toMatch(new RegExp(`\\b${l}\\b`));
    expect(about("AUTO_MIGRATE")).toMatch(/\bfalse\b/);
    expect(about("AUTO_MIGRATE")).toMatch(/\btrue\b/);
    expect(about("DATABASE_URL_FILE")).toMatch(/file/i);
  });
});

describe("Dockerfile", () => {
  const df = read("Dockerfile");
  it("labels the image with the project's licence and with the runtime base of the FROM line", () => {
    expect(df).toContain('org.opencontainers.image.licenses="Apache-2.0"');
    const base = /^FROM\s+(\S+?)@sha256:\S+\s+AS\s+runtime$/m.exec(df)?.[1];
    expect(base).toBeTruthy();
    expect(df).toContain(`org.opencontainers.image.base.name="${base}"`);
  });
  it("pins every base image by digest and has the three stages", () => {
    const froms = [...df.matchAll(/^FROM\s+(\S+)(?:\s+AS\s+(\S+))?/gim)];
    expect(froms.map((m) => m[2])).toEqual(["deps", "build", "runtime"]);
    for (const m of froms) {
      if (m[1] !== "deps") expect(m[1]).toMatch(/@sha256:[0-9a-f]{64}$/);
    }
    expect(df).toContain("distroless/nodejs26");
    expect(froms[0]?.[1]).toMatch(/^node:26-/);
    expect(df).toContain("nonroot");
    expect(df).toContain("pnpm install --frozen-lockfile");
    expect(df).toContain("--mount=type=cache");
  });
  it("builds the frontend into /app/public", () => {
    expect(df).toContain("pnpm --filter @paneloom/frontend build");
    expect(df).toContain("/out/public");
  });
  it("declares the image contract in exec form", () => {
    expect(df).toContain('ENTRYPOINT ["/nodejs/bin/node", "/app/dist/cli.js"]');
    expect(df).toContain('CMD ["serve"]');
    expect(df).toContain("USER 65532:65532");
    expect(df).toContain("STOPSIGNAL SIGTERM");
    expect(df).toMatch(/HEALTHCHECK .*CMD \["\/nodejs\/bin\/node", "\/app\/dist\/cli.js", "healthcheck"\]/);
    for (const a of ["VERSION=0.0.0-dev", "REVISION=unknown", "CREATED=1970-01-01T00:00:00Z"]) {
      expect(df).toContain(`ARG ${a}`);
    }
  });
  it("the runtime stage installs production dependencies only", () => {
    expect(df).toMatch(/--prod\b|--production\b/);
  });
  it("sets WORKDIR /app and EXPOSE 8080 in the runtime stage", () => {
    const runtime = df.slice(df.lastIndexOf("FROM "));
    expect(runtime).toMatch(/^WORKDIR \/app$/m);
    expect(runtime).toMatch(/^EXPOSE 8080$/m);
  });
  it("keeps hadolint and trivy suppressions out of the Dockerfile and explains the ignored rules", () => {
    expect(df).not.toMatch(/hadolint\s+ignore\s*=/i);
    const lines = read(".hadolint.yaml").split("\n");
    let ignored = false;
    lines.forEach((l, i) => {
      if (/^\S/.test(l)) ignored = /^ignored\s*:/.test(l);
      if (ignored && /^\s*-\s*\S/.test(l)) expect(lines[i - 1], `.hadolint.yaml line ${i + 1}`).toMatch(/^\s*#\s*\S/);
    });
  });
  it(".dockerignore excludes the required paths", () => {
    const lines = read(".dockerignore").split("\n");
    for (const p of [".git", "node_modules", ".env", ".env.*", "!.env.example", ".factory", "coverage", "dist", "deploy"]) {
      expect(lines).toContain(p);
    }
  });
});

describe("compose", () => {
  const c = yaml("deploy/compose.yaml");
  it("app is hardened, postgres is not published", () => {
    expect(c.services.app).toMatchObject({
      read_only: true,
      cap_drop: ["ALL"],
      security_opt: ["no-new-privileges:true"],
      user: "65532:65532",
      init: true,
      ports: ["127.0.0.1:8080:8080"],
    });
    expect(c.services.app.environment.AUTO_MIGRATE).toBe("true");
    expect(c.services.app.depends_on.postgres.condition).toBe("service_healthy");
    expect(parseInt(c.services.app.stop_grace_period)).toBeGreaterThan(Number(c.services.app.environment.SHUTDOWN_TIMEOUT));
    expect(c.services.postgres.ports).toBeUndefined();
    expect(c.services.postgres.image).toMatch(/@sha256:[0-9a-f]{64}$/);
    expect(c.services.postgres.cap_drop).toEqual(["ALL"]);
    expect(c.services.postgres.healthcheck).toBeTruthy();
    expect(c.services.postgres.security_opt).toContain("no-new-privileges:true");
    expect(c.services.postgres.cap_add.length).toBeGreaterThanOrEqual(1);
    expect(c.services.postgres.cap_add.length).toBeLessThanOrEqual(8);
    expect(Number(/postgres:(\d+)/.exec(c.services.postgres.image)?.[1] ?? 16)).toBeGreaterThanOrEqual(16);
    expect(c.services.postgres.volumes.some((v: string) => v.startsWith("pgdata:/var/lib/postgresql"))).toBe(true);
    expect(Object.keys(c.volumes)).toContain("pgdata");
    expect(read("deploy/compose.yaml")).toContain("PANELOOM_DB_PASSWORD");
  });

  it("requires the token and the key: no default, no placeholder (audit M6)", () => {
    const env = c.services.app.environment;
    expect(env.AUTH_TOKEN).toMatch(/^\$\{PANELOOM_AUTH_TOKEN:\?.+\}$/);
    expect(env.SECRET_KEY).toMatch(/^\$\{PANELOOM_SECRET_KEY:\?.+\}$/);
    expect(read("deploy/compose.yaml")).not.toMatch(/dev-only-token|0{64}/);
  });

  it("requires the three database passwords: no default, no dev-only value (security-before-public)", () => {
    const text = read("deploy/compose.yaml");
    for (const v of ["PANELOOM_DB_PASSWORD", "PANELOOM_SANDBOX_WRITER_PASSWORD", "PANELOOM_SANDBOX_READER_PASSWORD"]) {
      const uses = text.match(new RegExp(`\\$\\{${v}[^}]*\\}`, "g")) ?? [];
      expect(uses.length, v).toBeGreaterThanOrEqual(2);
      for (const u of uses) expect(u, v).toMatch(new RegExp(`^\\$\\{${v}:\\?.+\\}$`));
    }
    expect(text).not.toContain("dev-only");
  });
});

describe("kubernetes", () => {
  const dir = "deploy/k8s";
  const kust = yaml(`${dir}/kustomization.yaml`);
  const docs: Any[] = (kust.resources as string[]).flatMap((f) =>
    parseAllDocuments(read(`${dir}/${f}`)).map((d) => d.toJSON()),
  );
  const kind = (k: string): Any => docs.find((d) => d.kind === k);

  it("renders every required kind once and no Secret", () => {
    for (const k of ["Deployment", "Service", "Ingress", "HorizontalPodAutoscaler", "PodDisruptionBudget", "NetworkPolicy", "Job", "ConfigMap"]) {
      expect(docs.filter((d) => d.kind === k), k).toHaveLength(1);
    }
    expect(docs.some((d) => d.kind === "Secret")).toBe(false);
    expect(kust.resources).not.toContain("secret.example.yaml");
    expect(yaml(`${dir}/secret.example.yaml`).kind).toBe("Secret");
  });

  it("the Kubernetes and ECS examples name one published digest, the same everywhere", () => {
    const files = ["deploy/k8s/deployment.yaml", "deploy/k8s/migrate-job.yaml", "deploy/ecs/task-definition.json", "deploy/ecs/migrate-task-definition.json"];
    const digests = files.map((f) => /ghcr\.io\/sotream\/paneloom@(sha256:[0-9a-f]{64})/.exec(read(f))?.[1]);
    expect(new Set(digests).size).toBe(1);
    expect(digests[0]).toMatch(/^sha256:(?!0{64}$)/);
  });
  it("deployment and job follow the restricted profile", () => {
    for (const d of [kind("Deployment"), kind("Job")]) {
      const spec = d.spec.template.spec;
      expect(spec.securityContext).toMatchObject({
        runAsNonRoot: true, runAsUser: 65532, runAsGroup: 65532, fsGroup: 65532,
        seccompProfile: { type: "RuntimeDefault" },
      });
      expect(spec.automountServiceAccountToken).toBe(false);
      expect(spec.hostNetwork).toBeUndefined();
      expect(spec.volumes.some((v: Any) => v.hostPath)).toBe(false);
      for (const c of spec.containers) {
        expect(c.securityContext).toMatchObject({
          allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ["ALL"] },
        });
        expect(c.securityContext.privileged).toBeUndefined();
        expect(c.image).toMatch(/^ghcr\.io\/sotream\/paneloom@sha256:[0-9a-f]{64}$/);
        for (const r of ["requests", "limits"]) expect(Object.keys(c.resources[r]).sort()).toEqual(["cpu", "memory"]);
      }
    }
  });

  it("deployment: replicas, probes, timing, secret file", () => {
    const d = kind("Deployment");
    const spec = d.spec.template.spec;
    const c = spec.containers[0];
    expect(d.spec.replicas).toBeGreaterThanOrEqual(2);
    expect(d.spec.strategy.rollingUpdate.maxUnavailable).toBe(0);
    expect(spec.topologySpreadConstraints.map((t: Any) => t.topologyKey).sort()).toEqual([
      "kubernetes.io/hostname", "topology.kubernetes.io/zone",
    ]);
    expect(c.startupProbe.httpGet).toEqual({ path: "/startupz", port: 8080 });
    expect(c.livenessProbe.httpGet).toEqual({ path: "/livez", port: 8080 });
    expect(c.readinessProbe.httpGet).toEqual({ path: "/readyz", port: 8080 });
    expect(c.startupProbe.failureThreshold * c.startupProbe.periodSeconds).toBeGreaterThanOrEqual(60);
    const cm = kind("ConfigMap").data;
    expect(spec.terminationGracePeriodSeconds).toBeGreaterThanOrEqual(Number(cm.SHUTDOWN_TIMEOUT) + 10);
    expect(["false", undefined]).toContain(cm.AUTO_MIGRATE);
    // behind the Ingress every client has the proxy's address unless the proxy is trusted for `x-forwarded-for` (security audit M4)
    expect(parseTrustProxy(cm.TRUST_PROXY ?? "")).toMatchObject({ ok: true, list: expect.anything() });
    expect(c.env.some((e: Any) => e.name === "DATABASE_URL")).toBe(false);
    const file = c.env.find((e: Any) => e.name === "DATABASE_URL_FILE").value as string;
    const mount = c.volumeMounts.find((m: Any) => file.startsWith(`${m.mountPath}/`));
    expect(spec.volumes.find((v: Any) => v.name === mount.name).secret).toBeTruthy();
    expect(c.volumeMounts.some((m: Any) => m.mountPath === "/tmp")).toBe(true);
  });

  it("job migrates", () => {
    const j = kind("Job");
    expect(j.spec.template.spec.containers[0].args).toEqual(["migrate"]);
    expect(["Never", "OnFailure"]).toContain(j.spec.template.spec.restartPolicy);
    expect(j.spec.backoffLimit).toBeDefined();
    expect(j.spec.ttlSecondsAfterFinished).toBeDefined();
  });

  it("service maps port 80 to the named container port http; HPA is autoscaling/v2 and PDB policy/v1", () => {
    const port = kind("Service").spec.ports.find((x: Any) => x.port === 80);
    expect(port.targetPort).toBe("http");
    const container = kind("Deployment").spec.template.spec.containers[0];
    expect(container.ports).toContainEqual(expect.objectContaining({ name: "http", containerPort: 8080 }));
    expect(kind("HorizontalPodAutoscaler").apiVersion).toBe("autoscaling/v2");
    expect(kind("PodDisruptionBudget").apiVersion).toBe("policy/v1");
  });

  it("the Ingress routes the paths of the app and not the probes (audit L10)", () => {
    const paths: Any[] = kind("Ingress").spec.rules.flatMap((r: Any) => r.http.paths);
    expect(paths.map((p: Any) => `${p.pathType} ${p.path}`).sort()).toEqual(
      ["Exact /", "Exact /favicon.svg", "Exact /index.html", "Prefix /api", "Prefix /assets", "Prefix /auth"],
    );
    for (const p of paths as Any[]) for (const probe of ["/readyz", "/livez", "/startupz"]) {
      expect(p.pathType === "Prefix" ? probe.startsWith(p.path + "/") || probe === p.path : probe === p.path, `${p.path} routes ${probe}`).toBe(false);
    }
  });

  it("PUBLIC_URL of the ConfigMap is the Ingress host, so the Host check passes (audit M6)", () => {
    const hosts = kind("Ingress").spec.rules.map((r: Any) => r.host);
    expect(hosts).toContain(new URL(kind("ConfigMap").data.PUBLIC_URL).host);
  });

  it("the example Secret holds placeholders that the service refuses", () => {
    const d = yaml(`${dir}/secret.example.yaml`).stringData;
    const env = { DATABASE_URL: "postgres://u:p@db.example/paneloom", AUTH_TOKEN: d["auth-token"], SECRET_KEY: d["secret-key"] };
    expect(() => loadConfig(env, "serve")).toThrow(/AUTH_TOKEN: refused[\s\S]*SECRET_KEY/);
  });

  it("network policy selects the pods of the Deployment and the Job", () => {
    const sel = kind("NetworkPolicy").spec.podSelector.matchLabels ?? {};
    for (const k of ["Deployment", "Job"]) {
      const labels = kind(k).spec.template.metadata.labels as Record<string, string>;
      for (const [a, b] of Object.entries(sel)) expect(labels[a], `${k} ${a}`).toBe(b);
    }
  });

  it("network policy closes egress", () => {
    const np = kind("NetworkPolicy").spec;
    expect(np.policyTypes).toEqual(expect.arrayContaining(["Ingress", "Egress"]));
    for (const rule of np.egress) {
      for (const p of rule.ports) expect([53, 5432]).toContain(p.port);
    }
    expect(np.ingress.flatMap((r: Any) => r.ports.map((p: Any) => p.port))).toEqual([8080]);
  });
});

describe("ecs", () => {
  const task = json("deploy/ecs/task-definition.json");
  const c = task.containerDefinitions[0];
  it("service container", () => {
    expect(task).toMatchObject({ requiresCompatibilities: ["FARGATE"], networkMode: "awsvpc" });
    expect(c).toMatchObject({ essential: true, user: "65532", readonlyRootFilesystem: true });
    expect(c.linuxParameters).toMatchObject({ initProcessEnabled: true, capabilities: { drop: ["ALL"] } });
    expect(c.portMappings.map((p: Any) => p.containerPort)).toContain(8080);
    expect(c.secrets.find((s: Any) => s.name === "DATABASE_URL").valueFrom).toMatch(/^arn:aws:secretsmanager:/);
    expect(c.healthCheck.command).toEqual(["CMD", "/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]);
    expect(c.logConfiguration.logDriver).toBe("awslogs");
    const t = Number(c.environment.find((e: Any) => e.name === "SHUTDOWN_TIMEOUT").value);
    expect(c.stopTimeout).toBeGreaterThan(t);
    expect(c.stopTimeout).toBeLessThanOrEqual(120);
  });
  it("migration task and service", () => {
    const m = json("deploy/ecs/migrate-task-definition.json").containerDefinitions[0];
    expect(m.command).toEqual(["migrate"]);
    expect(m.portMappings).toBeUndefined();
    expect(m.healthCheck).toBeUndefined();
    expect(m.image).toBe(c.image);
    const s = json("deploy/ecs/service.json");
    expect(s.deploymentConfiguration).toMatchObject({
      deploymentCircuitBreaker: { enable: true, rollback: true }, minimumHealthyPercent: 100, maximumPercent: 200,
    });
    expect(s.healthCheckGracePeriodSeconds).toBeGreaterThanOrEqual(60);
  });
});

describe("deploy docs and credentials", () => {
  it("README topics", () => {
    const r = read("deploy/README.md");
    for (const t of ["paneloom migrate", "AUTO_MIGRATE", "SHUTDOWN_TIMEOUT", "terminationGracePeriodSeconds"]) {
      expect(r).toContain(t);
    }
  });
  it("contains no key material or AWS key ids", () => {
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
    for (const f of walk(join(root, "deploy"))) {
      const t = readFileSync(f, "utf8");
      expect(t, f).not.toMatch(/AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY/);
    }
  });
  it(".kube-linter.yaml keeps the security checks", () => {
    const excluded = (yaml(".kube-linter.yaml").checks.exclude ?? []) as string[];
    for (const c of ["no-read-only-root-fs", "run-as-non-root", "unset-cpu-requirements", "unset-memory-requirements",
      "no-anti-affinity", "drop-net-raw-capability"]) {
      expect(excluded).not.toContain(c);
    }
  });
  it(".trivyignore explains every suppression and the CI scan uses it", () => {
    const lines = read(".trivyignore").split("\n");
    const ids = lines.map((l, i) => [l, i] as const).filter(([l]) => /^CVE-\d+-\d+$/.test(l.trim()));
    for (const [, i] of ids) expect(lines[i - 1]?.trim().startsWith("#"), `line ${i + 1}`).toBe(true);
    const ci = read(".github/workflows/ci.yaml");
    expect(ci).toContain("--ignorefile /.trivyignore");
    expect(ci).toContain("--ignore-unfixed --severity HIGH,CRITICAL --exit-code 1");
  });
  it("deployment has preferred pod anti-affinity on hostname and keeps topology spread", () => {
    const spec = yaml("deploy/k8s/deployment.yaml").spec.template.spec;
    const prefs = spec.affinity.podAntiAffinity.preferredDuringSchedulingIgnoredDuringExecution;
    expect(prefs.some((p: Any) => p.podAffinityTerm.topologyKey === "kubernetes.io/hostname")).toBe(true);
    expect(spec.topologySpreadConstraints.length).toBeGreaterThan(0);
  });
});

describe("ci", () => {
  const text = read(".github/workflows/ci.yaml");
  const wf = yaml(".github/workflows/ci.yaml");
  it("triggers, permissions, concurrency", () => {
    if (wf.on.pull_request === undefined) {
      // Paused while Actions billing is off: manual runs only, and the comment keeps the real triggers to restore.
      expect(Object.keys(wf.on)).toEqual(["workflow_dispatch"]);
      expect(text).toContain("#   pull_request:");
      expect(text).toContain("#     branches: [main]");
    } else {
      expect(wf.on.push.branches).toEqual(["main"]);
    }
    expect(wf.permissions).toEqual({ contents: "read" });
    // Cancel older runs of a branch, never a run on main.
    expect(wf.concurrency["cancel-in-progress"]).toBe("${{ github.ref != 'refs/heads/main' }}");
    for (const j of Object.values<Any>(wf.jobs)) expect(j.permissions).toBeUndefined();
  });
  it("a skipped job costs nothing: every heavy job is gated by scope, check and audit always run", () => {
    for (const j of ["integration", "data", "oidc-provider", "evals", "image", "manifests", "compose"]) {
      expect(wf.jobs[j].needs, j).toBe("scope");
      expect(wf.jobs[j].if, j).toMatch(/^needs\.scope\.outputs\.(server|image|manifests|compose) == 'true'$/);
    }
    for (const j of ["check", "audit"]) expect(wf.jobs[j].if, j).toBeUndefined();
  });
  it("ci-ok waits for every other job and is red for a failed or a cancelled one", () => {
    const job = wf.jobs["ci-ok"];
    expect([...job.needs].sort()).toEqual(Object.keys(wf.jobs).filter((j) => j !== "ci-ok").sort());
    expect(job.if).toBe("always()");
    expect(job.strategy).toBeUndefined();
    expect(job.steps[0].env.BAD).toBe("${{ contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled') }}");
    expect(job.steps[0].run).toContain('[ "$BAD" = "false" ]');
  });
  it("pins third-party actions and publishes nothing", () => {
    for (const m of text.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
      if (!m[1]?.startsWith("./")) expect(m[1]).toMatch(/@[0-9a-f]{40}/);
    }
    for (const bad of ["docker/login-action", "push: true", "--push", "id-token"]) expect(text).not.toContain(bad);
    for (const m of text.matchAll(/(?<![-\w])secrets\.([A-Za-z_]+)/g)) expect(m[1]).toBe("GITHUB_TOKEN");
    expect(text).not.toContain("continue-on-error");
    expect(text).not.toContain("|| true");
  });
  it("scripts/smoke-image.sh is executable and runs the specified checks", () => {
    expect(statSync(join(root, "scripts/smoke-image.sh")).mode & 0o111).not.toBe(0);
    const sh = read("scripts/smoke-image.sh");
    for (const n of ["--read-only", "--cap-drop=ALL", "no-new-privileges", "65532", "livez", "startupz", "readyz", "healthcheck", "docker stop", "migrate"])
      expect(sh, n).toContain(n);
  });
  it("the image job runs the image checks, the smoke test and the test of the smoke test", () => {
    for (const f of ["check-image.sh", "smoke-image.sh", "test-smoke-image.sh"]) {
      expect(statSync(join(root, "scripts", f)).mode & 0o111, f).not.toBe(0);
      expect(JSON.stringify(wf.jobs.image.steps), f).toContain(`scripts/${f}`);
    }
  });
  it("the image job makes an SPDX bill of materials, checks it and keeps it without publishing", () => {
    expect(statSync(join(root, "scripts/check-sbom.sh")).mode & 0o111).not.toBe(0);
    const steps = JSON.stringify(wf.jobs.image.steps);
    expect(steps).toContain("--format spdx-json");
    expect(steps).toContain("scripts/check-sbom.sh");
    const upload = wf.jobs.image.steps.find((st: Any) => String(st.uses ?? "").startsWith("actions/upload-artifact@"));
    expect(upload.with["if-no-files-found"]).toBe("error");
    expect(upload.with.path).toBe("sbom/paneloom.spdx.json");
  });
  it("has the fifteen jobs (the thirteen checks, the scope job and ci-ok) and both architectures", () => {
    expect(Object.keys(wf.jobs).sort()).toEqual(["a11y", "audit", "check", "ci-ok", "compose", "data", "eval-gate", "evals", "image", "integration", "manifests", "oidc-provider", "restore", "scope", "store-upgrade"]);
    expect(text).toContain("--platform linux/amd64,linux/arm64");
    expect(text).toContain("pnpm audit --audit-level=high");
    expect(text).toContain("--ignore-unfixed --severity HIGH,CRITICAL --exit-code 1");
    expect(wf.jobs.integration.env.TEST_DATABASE_URL).toBeTruthy();
  });
  it("the oidc-provider job starts a digest-pinned Keycloak with the realm file and runs the real-provider test", () => {
    const job = wf.jobs["oidc-provider"];
    expect(job.env.KEYCLOAK_IMAGE).toMatch(/^quay\.io\/keycloak\/keycloak:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/);
    expect(job.env.OIDC_TEST_ISSUER).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/realms\/paneloom-test$/);
    const steps = JSON.stringify(job.steps);
    expect(steps).toContain("paneloom-test-realm.json");
    expect(steps).toContain("--import-realm");
    expect(steps).toContain("test/oidc-provider.integration.test.ts");
    expect(steps).not.toContain("0.0.0.0");
    expect(existsSync(join(root, "packages/backend/test/fixtures/keycloak/paneloom-test-realm.json"))).toBe(true);
  });
  it("dependabot ecosystems", () => {
    const d = yaml(".github/dependabot.yml");
    const eco = d.updates.map((u: Any) => [u["package-ecosystem"], u.schedule.interval]);
    for (const e of ["npm", "docker", "docker-compose", "github-actions"]) expect(eco).toContainEqual([e, "weekly"]);
    const dir = (e: string) => d.updates.find((u: Any) => u["package-ecosystem"] === e).directory;
    expect([dir("npm"), dir("docker"), dir("docker-compose")]).toEqual(["/", "/", "/deploy"]);
    // Storybook's packages are updated together
    expect(d.updates.find((u: Any) => u["package-ecosystem"] === "npm").groups.storybook.patterns).toEqual(["storybook", "@storybook/*"]);
    // the tested MySQL and MariaDB lines stay: only digest and patch updates are proposed
    const images = d.updates.find((u: Any) => u.directory === "/packages/data/test/images");
    for (const name of ["mysql", "mariadb"]) {
      const rule = images.ignore.find((i: Any) => i["dependency-name"] === name);
      expect(rule?.["update-types"], name).toEqual(["version-update:semver-major", "version-update:semver-minor"]);
    }
  });
});
