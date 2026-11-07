import { cpSync, mkdirSync } from "node:fs";
mkdirSync("dist", { recursive: true });
cpSync("src/styles.css", "dist/styles.css");
cpSync("src/styles", "dist/styles", { recursive: true });
cpSync("src/fonts", "dist/fonts", { recursive: true });
