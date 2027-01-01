/** Read reference functions from the bundled game; never execute the game bundle. */
import ts from "typescript";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

export async function nativeMethods(requests) {
  const text = await readFile("public/assets/main/index.js", "utf8");
  const source = ts.createSourceFile(
    "Game.js",
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const result = {};
  for (const statement of source.statements) {
    const call = statement.expression;
    if (!ts.isCallExpression(call) || !ts.isStringLiteral(call.arguments[0]))
      continue;
    const module = call.arguments[0].text.split("/").pop().replace(".ts", "");
    if (!requests[module]) continue;
    function visit(node) {
      if (
        ts.isBinaryExpression(node) &&
        ts.isPropertyAccessExpression(node.left) &&
        ts.isFunctionExpression(node.right) &&
        requests[module].includes(node.left.name.text)
      ) {
        const key = `${module}.${node.left.name.text}`;
        // CharacterManager also defines Line.judgeCrossRec after Rectangle.
        if (!result[key]) result[key] = node.right.getText(source);
      }
      ts.forEachChild(node, visit);
    }
    visit(statement);
  }
  for (const [module, names] of Object.entries(requests))
    for (const name of names)
      if (!result[`${module}.${name}`])
        throw Error(`Missing native reference: ${module}.${name}`);
  return result;
}

export function referenceFunction(source, globals = {}) {
  return vm.runInNewContext(`(${source})`, globals, { timeout: 1000 });
}

export async function nativeRectangleDefinition() {
  const text = await readFile("public/assets/main/index.js", "utf8");
  const source = ts.createSourceFile("Game.js", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  let factory, line;
  for (const statement of source.statements) {
    const call = statement.expression;
    if (!ts.isCallExpression(call) || !ts.isStringLiteral(call.arguments[0]) ||
        !call.arguments[0].text.endsWith("/CharacterManager.ts")) continue;
    function visit(node) {
      if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteral(node.arguments[0]) &&
          node.arguments[0].text === "Rectangle") factory = node.arguments[1].getText(source);
      if (ts.isFunctionDeclaration(node) && node.name?.text === "A") line = node.getText(source);
      ts.forEachChild(node, visit);
    }
    visit(statement);
  }
  if (!factory || !line) throw Error("Current native Rectangle factory not found");
  return {factory, line};
}

export async function nativeNodePool() {
  const cc = await readFile("public/cocos-js/cc.js", "utf8");
  const match = cc.match(/System\.register\(\[["'](\.\/[^"']+)["']/);
  // The cc facade can change export aliases between engine builds.
  const path = match
    ? new URL(match[1], new URL("../../public/cocos-js/cc.js", import.meta.url))
    : null;
  if (!path) throw Error("Cannot resolve current Cocos implementation");
  const text = await readFile(path, "utf8");
  const source = ts.createSourceFile(
    "Cocos.js",
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  let factory;
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      node.arguments.length === 2 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      const code = node.arguments[1].getText(source);
      if (
        code.startsWith("function(){function") &&
        code.includes("this._pool=[],this.poolHandlerComp=")
      )
        factory = code;
    }
    if (!factory) ts.forEachChild(node, visit);
  }
  visit(source);
  if (!factory) throw Error("Cannot locate current Cocos NodePool factory");
  return vm.runInNewContext(`(${factory})`, {}, { timeout: 1000 });
}
