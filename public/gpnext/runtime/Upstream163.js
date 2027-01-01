import { installRendering } from "./Rendering.js";
import { initWidescreen } from "./Widescreen.js";
import { workbenchStyles } from "../ui/Workbench.js";
function installLinuxPresentation(cc) {
  installRendering(cc);
  initWidescreen();
}
function installWorkbenchPresentation() {
  const style = document.createElement("style");
  style.id = "gardendless-workbench";
  style.textContent = workbenchStyles;
  const observer = new MutationObserver(() => {
    if (document.getElementById("gp-overlay") && document.head.lastElementChild !== style) {
      document.head.appendChild(style);
    }
  });
  observer.observe(document.head, { childList: true });
  observer.observe(document.body, { childList: true });
  document.head.appendChild(style);
}
export {
  installLinuxPresentation,
  installWorkbenchPresentation
};
