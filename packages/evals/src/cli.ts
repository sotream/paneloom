#!/usr/bin/env node
import { runCli } from "./run-cli.js";

runCli(process.argv.slice(2), process.env, { out: (t) => void process.stdout.write(t), err: (t) => void process.stderr.write(t) }).then(
  (code) => process.exit(code),
  (err: unknown) => {
    process.stderr.write(`paneloom-eval: ${err instanceof Error ? err.message : "failed"}\n`);
    process.exit(1);
  },
);
