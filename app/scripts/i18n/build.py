# Une keys.json con tx/<lang>.txt (una línea por texto, mismo orden) y escribe app/src/locales/<lang>.json
import json, re, sys, glob, os
here = os.path.dirname(os.path.abspath(__file__))
keys = json.load(open(os.path.join(here, "keys.json"), encoding="utf-8"))
out = os.path.join(here, "..", "..", "src", "locales")
ok = True
for f in sorted(glob.glob(os.path.join(here, "tx", "*.txt"))):
    lang = os.path.basename(f)[:-4]
    lines = open(f, encoding="utf-8").read().split("\n")
    while lines and lines[-1] == "": lines.pop()
    if len(lines) != len(keys):
        print(f"{lang}: {len(lines)} líneas, se esperaban {len(keys)}"); ok = False; continue
    d = {}
    for k, v in zip(keys, lines):
        v = v.strip()
        lead = k[: len(k) - len(k.lstrip())]; trail = k[len(k.rstrip()):]
        v = lead + v + trail
        if set(re.findall(r"\{\w+\}", k)) != set(re.findall(r"\{\w+\}", v)):
            print(f"{lang}: placeholders distintos en {k!r} -> {v!r}"); ok = False
        d[k] = v
    json.dump(d, open(os.path.join(out, f"{lang}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(lang, "ok")
sys.exit(0 if ok else 1)
