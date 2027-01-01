import {createNativeTools164} from '../../runtime/NativeTools164.js';
import {renderVisualTools} from '../../runtime/VisualTools.js';
import { createCheatsTab } from "./Cheats.js";
import { createDiagnosticsTab } from "./Diagnostics.js";
import { o } from "../Translations.js";
import { o as navigationButton } from "../Components.js";
import { t } from "./Settings.js";
import { t as createPages } from "./Pages.js";
function createToolsTab() {
  const trainer = createCheatsTab(), diagnostics = createDiagnosticsTab(), nativeTools = createNativeTools164();
  return createPages({
    root: {
      render(container, navigate) {
        container.classList.add("gp-tools");
        nativeTools.render(container);
        renderVisualTools(container);
        t(container);
        container.append(
          navigationButton(o("cheats.title"), () => navigate("trainer")),
          navigationButton(o("diagnostics.title"), () => navigate("diagnostics"))
        );
      },
      onActivate: () => nativeTools.onActivate?.(),
      onDeactivate: () => nativeTools.onDeactivate?.()
    },
    trainer: {
      labelKey: "cheats.title",
      render: (container) => trainer.render(container),
      onActivate: () => trainer.onActivate?.(),
      onDeactivate: () => trainer.onDeactivate?.()
    },
    diagnostics: {
      labelKey: "diagnostics.title",
      render: (container) => diagnostics.render(container),
      onActivate: () => diagnostics.onActivate?.(),
      onDeactivate: () => diagnostics.onDeactivate?.(),
      onBack: () => diagnostics.onBack?.()
    }
  });
}
export {
  createToolsTab
};
