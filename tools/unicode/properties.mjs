import { readFileSync, writeFileSync } from "node:fs";

// What Node accepts depends on its version.
if (process.version !== "v26.10.0") throw new Error(`Node is ${process.version}, expected v26.10.0`);

// Writes the names that `\p{...}` may use. The values of gc and sc come from the Unicode data, the others from
// https://tc39.es/ecma262/#table-binary-unicode-properties and #table-binary-unicode-properties-of-strings.
const URL_OF_DATA = "https://www.unicode.org/Public/17.0.0/ucd/PropertyValueAliases.txt";

const BINARY = `ASCII ASCII_Hex_Digit AHex Alphabetic Alpha Any Assigned Bidi_Control Bidi_C Bidi_Mirrored Bidi_M Case_Ignorable
CI Cased Changes_When_Casefolded CWCF Changes_When_Casemapped CWCM Changes_When_Lowercased CWL
Changes_When_NFKC_Casefolded CWKCF Changes_When_Titlecased CWT Changes_When_Uppercased CWU Dash
Default_Ignorable_Code_Point DI Deprecated Dep Diacritic Dia Emoji Emoji_Component EComp Emoji_Modifier EMod
Emoji_Modifier_Base EBase Emoji_Presentation EPres Extended_Pictographic ExtPict Extender Ext Grapheme_Base Gr_Base
Grapheme_Extend Gr_Ext Hex_Digit Hex IDS_Binary_Operator IDSB IDS_Trinary_Operator IDST ID_Continue IDC ID_Start IDS
Ideographic Ideo Join_Control Join_C Logical_Order_Exception LOE Lowercase Lower Math Noncharacter_Code_Point NChar
Pattern_Syntax Pat_Syn Pattern_White_Space Pat_WS Quotation_Mark QMark Radical Regional_Indicator RI
Sentence_Terminal STerm Soft_Dotted SD Terminal_Punctuation Term Unified_Ideograph UIdeo Uppercase Upper
Variation_Selector VS White_Space space XID_Continue XIDC XID_Start XIDS`.split(/\s+/);

const STRINGS = `Basic_Emoji Emoji_Keycap_Sequence RGI_Emoji_Modifier_Sequence RGI_Emoji_Flag_Sequence
RGI_Emoji_Tag_Sequence RGI_Emoji_ZWJ_Sequence RGI_Emoji`.split(/\s+/);

const data = await (await fetch(URL_OF_DATA)).text();
const values = (property) =>
  data.split("\n").flatMap((line) => {
    const [name, ...aliases] = line.replace(/#.*/, "").split(";").map((part) => part.trim());
    return name === property ? aliases : [];
  });

/** One string of names, each between bars. Node must know them all. */
function names(name, list, accepts) {
  const kept = [...new Set(list)].filter(accepts);
  const lost = list.filter((value) => !accepts(value));
  if (lost.length) console.log(`${name}: Node refuses ${lost.join(" ")}`);
  const lines = [""];
  for (const value of kept.sort()) {
    if (lines.at(-1).length + value.length > 100) lines.push("");
    lines[lines.length - 1] += `${value} `;
  }
  console.log(`${name}: ${kept.length}`);
  return `priv const ${name}: [str; ${lines.length}] = [\n${lines.map((line) => `    " ${line}",`).join("\n")}\n]\n`;
}

const accepts = (text, flags) => {
  try {
    new RegExp(text, flags);
    return true;
  } catch {
    return false;
  }
};

const out = new URL("../../src/regexp/property_table.blood", import.meta.url);
// The comment at the top has the license of Unicode, which must stay.
const [notice] = readFileSync(out, "utf8").split("namespace lava\n");
writeFileSync(
  out,
  `${notice}namespace lava

// A space comes before and after each name. The lines are short for people.
${names("CATEGORIES", values("gc"), (value) => accepts(`\\p{gc=${value}}`, "u"))}
${names("SCRIPTS", values("sc"), (value) => accepts(`\\p{sc=${value}}`, "u"))}
${names("BINARY_PROPERTIES", BINARY, (value) => accepts(`\\p{${value}}`, "u"))}
${names("STRING_PROPERTIES", STRINGS, (value) => accepts(`\\p{${value}}`, "v"))}`,
);
