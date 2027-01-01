/** Action labels use Title Case; prose, identifiers and stored values stay untouched. */
export function actionLabel(text) {
  return String(text).replace(/(^|\s)([a-z])/g, (_, space, letter) => space + letter.toUpperCase());
}
