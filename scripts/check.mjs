// Tum eklenti betiklerinin sozdizimini kontrol eder
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const files = [...readdirSync(".").filter((f) => f.endsWith(".js")), ...readdirSync("js").map((f) => "js/" + f)];
let bad = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  } catch (e) {
    bad++;
    console.error(String(e.stderr));
  }
}
console.log(`${files.length} dosya, ${bad} hata`);
process.exit(bad ? 1 : 0);
