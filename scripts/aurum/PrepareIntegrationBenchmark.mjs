import { build } from "esbuild";
import { writeFile, mkdir } from "node:fs/promises";
import { nativeMethods, nativeRectangleDefinition } from "./NativeMethods.mjs";
const methods = await nativeMethods({
  LnC: ["getAllPlants", "get3x3"],
  Lane: ["update", "zombiePool"],
  ArrayGet: ["shuffle"],
});
const rectangle = await nativeRectangleDefinition();
const bundle = await build({
  entryPoints: ["scripts/aurum/IntegrationBenchmark.js"],
  bundle: true,
  format: "esm",
  platform: "browser",
  write: false,
});
await mkdir("src-tauri/target/aurum", { recursive: true });
await writeFile(
  "src-tauri/target/aurum/integration-benchmark.html",
  '<!doctype html><meta charset="utf-8"><title>Aurum CPU benchmark</title><p>Measuring isolated native helpers…</p>' +
    `<script>globalThis.__aurumNativeMethods=${JSON.stringify(methods).replaceAll("<", "\\u003c")};</script>` +
    `<script>globalThis.__aurumRectangleDefinition=${JSON.stringify(rectangle).replaceAll("<", "\\u003c")};</script>` +
    `<script type="module">${bundle.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script>`,
);
