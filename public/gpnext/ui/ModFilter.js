export function matchesModFilter(pack, active, query, filter) {
  const name = `${pack.fallbackName || ""} ${pack.runtimeNamespace || ""} ${pack.id}`.toLocaleLowerCase();
  if (!name.includes(query.trim().toLocaleLowerCase())) return false;
  if (filter === "enabled") return pack.enabled === true;
  if (filter === "disabled") return pack.enabled !== true;
  if (filter === "pending")
    return !active || active.enabled !== pack.enabled || active.contentDigest !== pack.contentDigest;
  return true;
}
