const { spawnSync } = require("node:child_process");
const path = require("node:path");

const args = process.argv.slice(2);
const env = { ...process.env };

// Node 20.18 necesita --experimental-require-module para magic-string ESM en @tailwindcss/postcss.
// Node 22+ (Vercel por defecto) ya lo soporta de forma nativa.
const major = Number(process.versions.node.split(".")[0]);
if (major === 20 && !(env.NODE_OPTIONS || "").includes("--experimental-require-module")) {
  env.NODE_OPTIONS = `${env.NODE_OPTIONS || ""} --experimental-require-module`.trim();
}

const nextBin = require.resolve("next/dist/bin/next");
const result = spawnSync(process.execPath, [nextBin, ...args], {
  stdio: "inherit",
  env,
  cwd: path.resolve(__dirname, ".."),
});

process.exit(result.status ?? 1);
