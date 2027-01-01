function setBootStage(stage) {
  const label = document.querySelector("#gd-boot-stage");
  if (label) label.textContent = stage;
}
function finishBootScreen() {
  const screen = document.querySelector("#gd-boot-screen");
  if (screen) screen.remove();
}
export {
  finishBootScreen,
  setBootStage
};
