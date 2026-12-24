import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { rescans } from "../trees/reference.mjs";

const ts = createRequire(import.meta.url)("../../target/corpus/typescript/lib/typescript.js");
const { SyntaxKind } = ts;

const names = new Map([
  [SyntaxKind.EndOfFileToken, "end"],
  [SyntaxKind.Identifier, "identifier"],
  [SyntaxKind.PrivateIdentifier, "private_name"],
  [SyntaxKind.NumericLiteral, "number_literal"],
  [SyntaxKind.BigIntLiteral, "big_int_literal"],
  [SyntaxKind.StringLiteral, "string_literal"],
  [SyntaxKind.RegularExpressionLiteral, "reg_exp_literal"],
  [SyntaxKind.NoSubstitutionTemplateLiteral, "template_literal"],
  [SyntaxKind.TemplateHead, "template_head"],
  [SyntaxKind.TemplateMiddle, "template_middle"],
  [SyntaxKind.TemplateTail, "template_tail"],
  [SyntaxKind.JsxText, "jsx_text"],
  [SyntaxKind.JsxTextAllWhiteSpaces, "jsx_text"],
]);

function tokens(path) {
  const text = readFileSync(path, "utf8");
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext);
  const [error] = file.parseDiagnostics;
  if (error) throw new Error(`${path}: ${ts.flattenDiagnosticMessageText(error.messageText, " ")} at ${error.start}`);
  const { regexps, templates, texts, strings, hyphens } = rescans(file);
  const errors = [];
  const scanner = ts.createScanner(ts.ScriptTarget.ESNext, true, path.endsWith("x") ? ts.LanguageVariant.JSX : ts.LanguageVariant.Standard, text, (m) => errors.push(m.messageText ?? m.message));
  const lines = [];
  let unit = 0;
  let byte = 0;
  const toByte = (to) => {
    byte += Buffer.byteLength(text.slice(unit, to));
    unit = to;
    return byte;
  };
  for (;;) {
    const end = scanner.getTokenEnd();
    let mode = texts.has(end) ? "text" : strings.has(end) ? "value" : "next";
    let kind;
    if (mode === "text") {
      kind = scanner.scanJsxToken();
    } else if (mode === "value") {
      scanner.resetTokenState(strings.get(end));
      kind = scanner.scanJsxAttributeValue();
    } else {
      kind = scanner.scan();
    }
    const start = scanner.getTokenStart();
    if (hyphens.has(start)) {
      kind = scanner.scanJsxIdentifier();
      mode = "name";
    }
    if (regexps.has(start)) kind = scanner.reScanSlashToken();
    if (templates.has(start)) kind = scanner.reScanTemplateToken(true);
    const lineBreak = mode === "text" ? 0 : mode === "value" ? "?" : scanner.hasPrecedingLineBreak() ? 1 : 0;
    if (kind === SyntaxKind.LessThanSlashToken) {
      lines.push(`${toByte(start)} ${toByte(start + 1)} < ${lineBreak} ${mode}`);
      lines.push(`${toByte(start + 1)} ${toByte(start + 2)} / 0 next`);
      continue;
    }
    const name = names.get(kind) ?? ts.tokenToString(kind);
    lines.push(`${toByte(start)} ${toByte(scanner.getTokenEnd())} ${name} ${lineBreak} ${mode}`);
    if (kind === SyntaxKind.EndOfFileToken) break;
  }
  if (errors.length) throw new Error(`${path}: ${errors[0]}`);
  return lines;
}

mkdirSync("target/tokens", { recursive: true });
const list = [];
for (const path of process.argv.slice(2)) {
  const out = `target/tokens/${path.replaceAll("/", "_")}.txt`;
  const lines = tokens(path);
  writeFileSync(out, lines.join("\n"));
  list.push(`${path} ${out}`);
  console.log(`${path}: ${lines.length} tokens`);
}
writeFileSync("target/tokens/list.txt", list.join("\n"));
