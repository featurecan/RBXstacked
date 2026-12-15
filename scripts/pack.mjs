// Kullanim: npm run pack [-- 1.13.0] [--release]
// Surumu (verilirse) artirir, kontrol + test calistirir, ust klasore RBXstacked-<surum>.rar/.zip ve RBXstacked-firefox-<surum>.zip uretir ve eski surum arsivlerini siler.
// --release verilirse CHANGELOG.md icindeki ilgili surum notlariyla GitHub release olusturur.
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";

function extractChangelog(text, version) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((l) => l.trim() === `## ${version}`);
  if (start === -1) return "";
  const end = lines.findIndex((l, i) => i > start && l.startsWith("## "));
  return lines.slice(start + 1, end === -1 ? lines.length : end).join("\n").trim();
}

const root = resolve(".");
const out = dirname(root);
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const args = process.argv.slice(2);
const release = args.includes("--release");
const next = args.find((a) => !a.startsWith("-"));
if (next && !/^\d+\.\d+\.\d+$/.test(next)) throw new Error("surum 1.2.3 bicimde olmali");
const version = next || manifest.version;

let notes = "";
if (release) {
  notes = extractChangelog(readFileSync("CHANGELOG.md", "utf8"), version);
  if (!notes) throw new Error(`CHANGELOG.md icinde ${version} bolumu bulunamadi`);
}

if (next) {
  writeFileSync("manifest.json", readFileSync("manifest.json", "utf8").replace(`"version": "${manifest.version}"`, `"version": "${next}"`));
}

const run = (cmdArgs) => execFileSync(process.execPath, cmdArgs, { stdio: "inherit" });
run(["scripts/check.mjs"]);
const tests = readdirSync("tests").filter((f) => f.endsWith(".test.mjs")).map((f) => join("tests", f));
run(["--test", ...tests]);

const RAR = "C:\\Program Files\\WinRAR\\Rar.exe";
const WINRAR = "C:\\Program Files\\WinRAR\\WinRAR.exe";
if (!existsSync(RAR)) throw new Error("WinRAR bulunamadi: " + RAR);
if (!existsSync(WINRAR)) throw new Error("WinRAR bulunamadi: " + WINRAR);
for (const f of readdirSync(out)) {
  if (/^RBXstacked(?:-firefox)?-\d+\.\d+\.\d+\.(rar|zip)$/.test(f)) rmSync(join(out, f));
}
const rarTarget = join(out, `RBXstacked-${version}.rar`);
const zipTarget = join(out, `RBXstacked-${version}.zip`);
const firefoxTarget = join(out, `RBXstacked-firefox-${version}.zip`);
const skip = [".git", "docs", "css", "tests", "scripts", ".github", "node_modules"].flatMap((d) => [`-x*\\${d}\\*`, `-x*\\${d}`]);
const baseArgs = ["a", "-r", "-ep1", "-idq", ...skip, "-x*\\package.json"];
const commonArgs = [...baseArgs, "-apRBXstacked"];
execFileSync(RAR, [...commonArgs, rarTarget, join(root, "*")], { stdio: "inherit" });
execFileSync(WINRAR, [...commonArgs, "-afzip", zipTarget, join(root, "*")], { stdio: "inherit" });
execFileSync(WINRAR, [...baseArgs, "-afzip", firefoxTarget, join(root, "*")], { stdio: "inherit" });
console.log("Hazir: " + rarTarget);
console.log("Hazir: " + zipTarget);
console.log("Hazir: " + firefoxTarget);

if (release) {
  execFileSync("gh", ["release", "create", `v${version}`, zipTarget, firefoxTarget, "--notes", notes], { stdio: "inherit" });
}
