"""Builds the pages in the other languages from index.html: it/index.html, it/words.js and so on, and sitemap.xml.

  languages.py            writes them all again
  languages.py texts      prints the English texts, one per line, as they have to be translated
  languages.py missing    says what has no translation yet: it is shown in English

.github/lang/<language>.json has the translations by their English text, so one that changes in English
goes back to English until it is translated again. In a text, <1>...</1> is a link or another tag of the
page, {1} is one that stays as it is, and {name} is filled in by app.js.
"search/<widget>" has the words that people look for, from the keywords of the Store listing.
catalog.json is WidBar's own and is only read here.
"""
import html.parser
import json
import pathlib
import re
import sys

SITE = pathlib.Path(__file__).resolve().parents[2]
TEXTS = SITE / ".github" / "lang"
LANGUAGES = "de es fr it nl pl pt-BR pt-PT ru uk ja ko zh-CN zh-TW".split()
VOID = {"meta", "link", "img", "input", "br", "path", "circle", "use"}
CLOSED = {"script", "pre", "svg", "style"}        # nothing to translate inside
NAMES = {"WidBar", "Windows Central", "Microsoft Edge", "YouTube", "GitHub", "Discord"}
PROPERTIES = {"description", "og:title", "og:description", "og:image:alt"}


class Page(html.parser.HTMLParser):
    """Finds the texts of a page: each one is the inside of the first element that has words of its own."""

    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source, self.lines = source, [0]
        for line in source.splitlines(keepends=True):
            self.lines.append(self.lines[-1] + len(line))
        self.root = {"tag": "", "inner": 0, "children": [], "words": False, "attrs": {}}
        self.open, self.attributes = [self.root], []
        self.feed(source)
        self.texts = []
        self.collect(self.root)

    def at(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        start, raw = self.at(), self.get_starttag_text()
        attrs = dict(attrs)
        for name, value in attrs.items():
            if value and (name in ("alt", "aria-label", "placeholder") or name == "content" and (attrs.get("name") or attrs.get("property")) in PROPERTIES):
                place = start + raw.index(f'{name}="') + len(name) + 2
                self.attributes.append((place, place + len(raw[raw.index(f'{name}="') + len(name) + 2:].split('"')[0])))
        node = {"tag": tag, "attrs": attrs, "start": start, "inner": start + len(raw), "end": start + len(raw), "children": [], "words": False}
        self.open[-1]["children"].append(node)
        if tag not in VOID and not raw.endswith("/>"):
            self.open.append(node)

    def handle_endtag(self, tag):
        if tag in VOID or self.open[-1]["tag"] != tag:
            return
        node = self.open.pop()
        node["close"] = self.at()
        node["end"] = node["close"] + len(tag) + 3

    def handle_data(self, data):
        if data.strip():
            self.open[-1]["words"] = True

    def handle_entityref(self, name):
        self.open[-1]["words"] = True

    def collect(self, node):
        if node["tag"] in CLOSED or node["tag"] == "kbd" or "hreflang" in node["attrs"]:
            return
        if node["words"] and node is not self.root:
            self.texts.append(node)
            return
        for child in node["children"]:
            self.collect(child)

    def key(self, node):
        """The text with its tags numbered, and what each number stands for."""
        parts, tags, count = [], {}, 0

        def walk(parent, begin, end):
            nonlocal count
            place = begin
            for child in parent["children"]:
                parts.append(self.source[place:child["start"]])
                if child["tag"] == "img" or child["attrs"].get("class") == "keys" or child["tag"] == "svg":
                    count += 1
                    tags[f"{{{count}}}"] = self.source[child["start"]:child["end"]]
                    parts.append(f"{{{count}}}")
                else:
                    count += 1
                    number = count
                    tags[f"<{number}>"] = self.source[child["start"]:child["inner"]]
                    tags[f"</{number}>"] = f"</{child['tag']}>"
                    parts.append(f"<{number}>")
                    walk(child, child["inner"], child["close"])
                    parts.append(f"</{number}>")
                place = child["end"]
            parts.append(self.source[place:end])

        walk(node, node["inner"], node["close"])
        return "".join(parts), tags


def of_page(page):
    keys = [page.source[start:end] for start, end in page.attributes] + [page.key(node)[0] for node in page.texts]
    return [key for key in dict.fromkeys(keys) if key not in NAMES and not re.fullmatch(r"(\{\d+\})*(" + "|".join(NAMES) + r")", key)]


def of_script():
    script = (SITE / "app.js").read_text(encoding="utf-8")
    return list(dict.fromkeys(json.loads(f'"{text}"') for text in re.findall(r'\bsay\("((?:[^"\\]|\\.)*)"', script)))


def of_data():
    catalog = json.loads((SITE / "catalog.json").read_text(encoding="utf-8"))
    used = {widget["category"] for widget in catalog["widgets"]}
    texts = [f"kind/{kind['name']}" for kind in catalog["categories"] if kind["id"] in used]
    for widget in catalog["widgets"]:
        texts += [widget["summary"], widget["description"]]
    for version in json.loads((SITE / "changelog.json").read_text(encoding="utf-8")):
        texts += [version[key] for key in ("title", "text") if version.get(key)] + version.get("more", [])
    return list(dict.fromkeys(texts))


def write(language, page):
    known = json.loads((TEXTS / f"{language}.json").read_text(encoding="utf-8"))
    folder, changes = language.lower(), []
    for start, end in page.attributes:
        text = known.get(page.source[start:end])
        if text:
            changes.append((start, end, text.replace('"', "&quot;")))
    for node in page.texts:
        key, tags = page.key(node)
        text = known.get(key)
        if text:
            changes.append((node["inner"], node["close"], re.sub(r"</?\d+>|\{\d+\}", lambda found: tags[found[0]], text)))
    source = page.source
    for start, end, text in sorted(changes, reverse=True):
        source = source[:start] + text + source[end:]
    source = re.sub(r'<html lang="en" data-langs="[^"]*">', f'<html lang="{language}">', source)
    source = source.replace('<meta property="og:url" content="https://widbar.app/">', f'<meta property="og:url" content="https://widbar.app/{folder}/">')
    source = source.replace('<link rel="canonical" href="https://widbar.app/">', f'<link rel="canonical" href="https://widbar.app/{folder}/">')
    source = source.replace(' aria-current="page"', "")
    source = re.sub(r'href="(?:\./|([a-z-]+)/)" lang="([\w-]+)"', lambda found: f'href="../{found[1] + "/" if found[1] else ""}" lang="{found[2]}"' + (' aria-current="page"' if found[2] == language else ""), source)
    source = re.sub(r'(src|href)="(assets/|styles\.css|theme\.js|pictures\.js|app\.js|privacy\.html)', r'\1="../\2', source)
    version = re.search(r'app\.js\?v=(\d+)', source)[1]
    source = source.replace('  <script src="../app.js', f'  <script src="words.js?v={version}" defer></script>\n  <script src="../app.js')
    (SITE / folder).mkdir(exist_ok=True)
    (SITE / folder / "index.html").write_text(source, encoding="utf-8", newline="\n")
    words = {key: known[key] for key in of_script() + of_data() if key in known}
    words.update({key: text for key, text in known.items() if key.startswith("search/")})      # what people look for, never shown
    (SITE / folder / "words.js").write_text("// Written by .github/scripts/languages.py.\nconst words = " + json.dumps(words, ensure_ascii=False, indent=0) + ";\n", encoding="utf-8", newline="\n")
    return len(changes), len(words)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    page = Page((SITE / "index.html").read_text(encoding="utf-8"))
    wanted = of_page(page) + of_script() + of_data()
    what = sys.argv[1] if len(sys.argv) > 1 else ""
    if what == "texts":
        print("\n".join(wanted))
    elif what == "missing":
        for language in LANGUAGES:
            known = json.loads((TEXTS / f"{language}.json").read_text(encoding="utf-8"))
            print(language, [text for text in wanted if text not in known])
    else:
        for language in LANGUAGES:
            if (TEXTS / f"{language}.json").exists():
                print(language, "%d places on the page, %d texts for the script" % write(language, page))
        places = [""] + [f"{language.lower()}/" for language in LANGUAGES] + ["privacy"]
        (SITE / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                          + "".join(f"  <url><loc>https://widbar.app/{place}</loc></url>\n" for place in places) + "</urlset>\n", encoding="utf-8", newline="\n")
