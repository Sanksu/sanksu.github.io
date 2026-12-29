/**
 * Mitigation for CVE-2026-64670 / GHSA-crj3-q72p-ggqm.
 * Waline 3.18.0 fixes UserList rendering but still returns unsanitized
 * Markdown from parseMarkdown. Patch the three ESM comment entry points
 * used by Astro/Vite and fail installation if the expected code changes.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "..", "node_modules", "@waline", "client", "dist");
const files = ["slim.js", "component.js", "waline.js"];
const importStatement = 'import __wlPurify from "dompurify";\n';
const options = '{FORBID_TAGS:["form","input","style"],FORBID_ATTR:["autoplay","style"]}';
const identifier = "[A-Za-z0-9_$]+";
// Match parseMarkdown's destructuring and arrow expression, not other
// calls to marked.parse elsewhere in the generated module.
const parseMarkdown = new RegExp(
  "(\\(" + identifier + ",\\{emojiMap:" + identifier +
  ",highlighter:" + identifier + ",texRenderer:" + identifier +
  "\\}\\)=>)(" + identifier + "\\(" + identifier + "," + identifier +
  "\\)\\.parse\\(" + identifier + "\\(" + identifier + "," + identifier +
  "\\)\\))", "g",
);

for (const file of files) {
  const filePath = path.join(distDir, file);
  const content = fs.readFileSync(filePath, "utf8");
  const patched = content.includes(importStatement) &&
    content.includes("__wlPurify.sanitize(");
  if (patched) {
    if ([...content.matchAll(parseMarkdown)].length !== 0) {
      throw new Error(`[patch-waline] Unpatched preview remains in ${file}`);
    }
    console.log(`[patch-waline] Verified existing patch in ${file}`);
    continue;
  }
  const matches = [...content.matchAll(parseMarkdown)];
  if (matches.length !== 1 || content.includes("__wlPurify")) {
    throw new Error(`[patch-waline] Expected exactly one preview renderer in ${file}; found ${matches.length}`);
  }
  const result = importStatement + content.replace(
    parseMarkdown,
    (_, prefix, expression) => `${prefix}__wlPurify.sanitize(${expression},${options})`,
  );
  fs.writeFileSync(filePath, result, "utf8");
  console.log(`[patch-waline] Patched ${file} (CVE-2026-64670 mitigation)`);
}
