// Run from the project root with Node 24. Keep one URL per module in each release.
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
const read = path => readFileSync(path, "utf8");
const release = JSON.parse(read("manifest.json"));
const motif = JSON.parse(read("motif/manifest.json")).version;
const check = process.argv.includes("--check");
const version = check ? release.version : process.argv[2] ?? release.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Expected major.minor.patch");
function update(file, text) {
  if (text === read(file)) return;
  if (check) throw Error("Run node scripts/stamp-release.mjs to update " + file);
  writeFileSync(file, text);
}
const local = /(["'])(\.\/(?:motif\/)?[\w-]+\.(?:js|html|css))(?:\?v=[\d.]+)?(\?[^"']*|&[^"']*)?\1/g;
for (const file of readdirSync(".").filter(name => /\.(js|html)$/.test(name))) {
  let text = read(file).replace(local, (_, quote, path, query = "") => {
    if (!existsSync(path)) throw Error(file + " references missing " + path);
    // Generated Motif libraries also use the unversioned SDK bridge.
    const stamp = path === "./obr.js" ? "" : "?v=" + (path.startsWith("./motif/") ? motif : version);
    return quote + path + stamp + (query ? (stamp ? "&" : "?") + query.slice(1) : "") + quote;
  });
  if (file === "combat-log.html") text = text.replace(/url=\.\/index\.html\?(?:v=[\d.]+&)?combat-log=1/, "url=./index.html?v=" + version + "&combat-log=1");
  if (file === "chat.js") text = text.replace(/const RUNNING_VERSION = "[\d.]+";/, 'const RUNNING_VERSION = "' + version + '";');
  update(file, text);
}
update("manifest.json", read("manifest.json").replace(/"version": "[\d.]+"/, '"version": "' + version + '"')
  .replace(/\.html\?v=[\d.]+/g, ".html?v=" + version));
