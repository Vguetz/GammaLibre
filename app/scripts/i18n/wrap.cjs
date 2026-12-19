// Envuelve textos visibles en español con t("..."). Uso: node wrap.cjs <archivo> [--write]
const ts = require("typescript");
const fs = require("fs");
const file = process.argv[2], write = process.argv.includes("--write");
const src = fs.readFileSync(file, "utf8");
const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const SKIP_ATTR = new Set(["className","key","d","type","id","href","src","layoutId","style","mode","role","name","value","viewBox","fill","stroke","rel","target","loading","lang","data-on","inputMode","autoComplete"]);
const SKIP_PROP = new Set(["value","id","kind","action","mode","type","key","d","className","provider","event","bucket","order","filter","process","path","channel","icon"]);
const looksText = (s) => /[A-Za-zÁÉÍÓÚáéíóúñÑ¿¡]{2,}/.test(s) && !/^[a-z][A-Za-z0-9_.:-]*$/.test(s) && !/^(https?:|\/|\.\/|#|rgba?\(|linear-gradient|[0-9])/.test(s) && !/^[A-Z0-9_]+$/.test(s) && !/[{}<>=;]|=>/.test(s);
const edits = [], manual = [];
function attrName(n){ let p=n.parent; if(ts.isJsxExpression(p)) p=p.parent; return ts.isJsxAttribute(p)? p.name.getText(): null; }
function visit(n){
  if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n) && !ts.isTypeLiteralNode(n)) return;
  if (ts.isJsxText(n)) {
    const raw = n.getText(); const txt = raw.replace(/\s+/g," ").trim();
    if (/[A-Za-zÁÉÍÓÚáéíóúñ]/.test(txt)) {
      const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
      const keepL = lead.includes("\n") ? "" : lead, keepR = trail.includes("\n") ? "" : trail;
      edits.push([n.getStart(), n.end, `${keepL ? "{\" \"}" : ""}{t(${JSON.stringify(txt)})}${keepR ? "{\" \"}" : ""}`]);
    }
    return;
  }
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
    const s = n.text, p = n.parent;
    if (!looksText(s)) return;
    if (ts.isCallExpression(p) && p.expression.getText() === "t") return;
    if (ts.isBinaryExpression(p) && /===|!==|==|!=/.test(p.operatorToken.getText())) return;
    if (ts.isCaseClause(p) || ts.isElementAccessExpression(p) || ts.isLiteralTypeNode(p)) return;
    if (ts.isPropertyAssignment(p) && p.name === n) return;
    if (ts.isPropertyAssignment(p) && SKIP_PROP.has(p.name.getText())) return;
    const a = attrName(n); if (a && SKIP_ATTR.has(a)) return;
    if (ts.isCallExpression(p) && /^(api\.|invoke|listen|emit|supabase|from|select|eq|order|rpc|document\.|window\.|localStorage|new URL|console)/.test(p.expression.getText())) return;
    if (ts.isCallExpression(p) && /\.(from|select|eq|order|rpc|getItem|setItem|addEventListener|removeEventListener|querySelector|includes|startsWith|endsWith|split|join|replace|match|test|ilike|or|in|is|upload|remove|getPublicUrl|channel|on)$/.test(p.expression.getText())) return;
    const inJsxAttr = !!a;
    const rep = inJsxAttr && ts.isJsxAttribute(p) ? `{t(${JSON.stringify(s)})}` : `t(${JSON.stringify(s)})`;
    edits.push([n.getStart(), n.end, rep]);
    return;
  }
  if (ts.isTemplateExpression(n)) {
    const s = n.getText();
    if (/[A-Za-zÁÉÍÓÚáéíóúñ]{3,} [a-záéíóúñ]/.test(n.head.text + n.templateSpans.map(x=>x.literal.text).join(""))) {
      const { line } = sf.getLineAndCharacterOfPosition(n.getStart()); manual.push(`${line+1}: ${s}`);
    }
  }
  ts.forEachChild(n, visit);
}
visit(sf);
edits.sort((a,b)=>b[0]-a[0]);
let out = src; for (const [s,e,r] of edits) out = out.slice(0,s)+r+out.slice(e);
if (write) { if (!/from "\.\/i18n"|from "\.\.\/i18n"/.test(out)) { const rel = file.includes("components") || file.includes("landing") ? "../i18n" : "./i18n"; out = `import { t } from "${rel}";\n` + out; } fs.writeFileSync(file,out); }
console.log(`${file}: ${edits.length} textos`);
for (const [s,e,r] of edits.slice().reverse()) if(!write) console.log("  ", r.slice(0,110));
if (manual.length) { console.log("  MANUAL:"); manual.forEach(m=>console.log("   ",m.slice(0,160))); }
