import { createAurumHost } from "./Host.js";
const aurumHost = createAurumHost();
if (typeof window !== "undefined") {
  Object.defineProperty(globalThis, "__gardendlessAurumHost", { value: aurumHost, configurable: true });
}
export { aurumHost, createAurumHost };
