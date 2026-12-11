// Kullanim: npm run pack [-- 1.13.0]
// Surumu (verilirse) artirir, kontrol + test calistirir, masaustune RBXstacked-<surum>.rar uretir ve eski surum RAR'larini siler.
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";

const root = resolve(".");
const out = dirname(root);
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const next = process.argv[2];
if (next) {
  if (!/^\d+\.\d+\.\d+$/.test(next)) throw new Error("surum 1.2.3 bicimde olmali");
  writeFileSync("manifest.json", readFileSync("manifest.json", "utf8").replace(`"version": "${manifest.version}"`, `"version": "${next}"`));
}
const version = next || manifest.version;

const run = (args) => execFileSync(process.execPath, args, { stdio: "inherit" });
run(["scripts/check.mjs"]);
run(["--test", "tests/common.test.mjs"]);

const RAR = "C:\\Program Files\\WinRAR\\Rar.exe";
if (!existsSync(RAR)) throw new Error("WinRAR bulunamadi: " + RAR);
for (const f of readdirSync(out)) if (/^RBXstacked-\d+\.\d+\.\d+\.rar$/.test(f)) rmSync(join(out, f));
const target = join(out, `RBXstacked-${version}.rar`);
const skip = [".git", "docs", "css", "tests", "scripts", ".github", "node_modules"].flatMap((d) => [`-x*\\${d}\\*`, `-x*\\${d}`]);
execFileSync(RAR, ["a", "-r", "-ep1", "-idq", "-apRBXstacked", ...skip, "-x*\\package.json", target, join(root, "*")], { stdio: "inherit" });
console.log("Hazir: " + target);
