/** Match the implementation, not just its name, before bypassing native code. */
export async function matchesMethod(target, name, expected) {
  const method = target?.[name];
  if (typeof method !== "function") return false;
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(Function.prototype.toString.call(method)),
  );
  const actual = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  // Another mod may have installed a hook while the digest was pending.
  return actual === expected && target[name] === method;
}
