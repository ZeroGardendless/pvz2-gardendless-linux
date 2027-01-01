function createLiveSettingsRouter({ getState, getRegistry, getDefinition }) {
  function target(namespace) {
    const state = getState(), definition = getDefinition(namespace), registry = getRegistry(namespace);
    if (!registry || definition?.live !== true) return null;
    if (state.journal || state.recovery?.required) throw Error("Resolve the current configuration operation before editing live settings");
    const active = state.active.configuration.mods.find((pack) => (pack.runtimeNamespace || pack.id) === namespace && pack.enabled);
    const desired = state.desired.mods.find((pack) => (pack.runtimeNamespace || pack.id) === namespace && pack.enabled);
    if (!active || !desired || active.version !== desired.version || active.contentDigest !== desired.contentDigest) return null;
    return { registry, identity: { version: active.version, contentDigest: active.contentDigest, schemaVersion: definition.schemaVersion }, revision: state.desired.revision };
  }
  return { async read(namespace) {
    const current = target(namespace);
    if (!current) return null;
    return { ...await current.registry.getModSettings(namespace), editIdentity: current.identity, revision: current.revision, live: true };
  }, async set(namespace, key, value, review) {
    const current = target(namespace);
    if (!current) return { handled: false };
    const settings = await current.registry.getModSettings(namespace);
    if (review && JSON.stringify(review.editIdentity) !== JSON.stringify(current.identity)) throw Object.assign(Error("The mod version or schema changed; reopen its settings"), { code: "MOD_SETTING_CONTEXT_CHANGED" });
    if (review && JSON.stringify(review.value) !== JSON.stringify(settings.values[key])) throw Object.assign(Error("This live setting changed since it was displayed"), { code: "MOD_SETTING_CONFLICT", currentValue: settings.values[key], editIdentity: current.identity });
    await current.registry.updateModSetting(namespace, key, value);
    return { handled: true };
  }, async reset(namespace) {
    const current = target(namespace);
    if (!current) return false;
    await current.registry.resetModSettings(namespace);
    return true;
  } };
}
export {
  createLiveSettingsRouter
};
