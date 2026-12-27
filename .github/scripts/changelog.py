"""Keeps changelog.json, the list of versions that widbar.app shows, up to date.

  changelog.py release <release.json>    adds a published WidBar release (run by the workflow)
  changelog.py import <changelog.json>   takes over the list with titles that WidBar itself shows in About,
                                         in all its languages, and builds the pages again

Only published versions and only their public text end up in the file.
"""
import json
import pathlib
import re
import subprocess
import sys

FILE = pathlib.Path(__file__).resolve().parents[2] / "changelog.json"


def number(version):
    return [int(part) for part in version.split(".")]


def save(versions):
    versions.sort(key=lambda entry: number(entry["version"]), reverse=True)
    FILE.write_text(json.dumps(versions, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(len(versions), "versions, the latest is", versions[0]["version"])


def add_release(path):
    release = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    match = re.fullmatch(r"widbar-v(\d+(?:\.\d+){3})", release["tag_name"])
    if not match or release.get("draft") or release.get("prerelease"):
        print("Not a WidBar release, nothing to do")
        return
    versions = json.loads(FILE.read_text(encoding="utf-8"))
    if any(entry["version"] == match[1] for entry in versions):
        print(match[1], "is there already")
        return
    news = re.split(r"^## ", release["body"].replace("\r", ""), maxsplit=1, flags=re.M)[0]
    lines = [line[2:].strip() for line in news.split("\n") if line.startswith("- ")]
    if not lines:
        sys.exit("The release has no list of changes")
    entry = {"version": match[1], "date": release["published_at"][:10], "text": lines[0]}
    if lines[1:]:
        entry["more"] = lines[1:]
    save(versions + [entry])


def take_over(path):
    versions = []
    texts = {file: json.loads(file.read_text(encoding="utf-8")) for file in sorted((FILE.parent / ".github" / "lang").glob("*.json"))}
    for source in json.loads(pathlib.Path(path).read_text(encoding="utf-8")):
        if "date" not in source:            # still being prepared
            continue
        entry = {"version": source["version"], "date": source["date"]}
        for key in ("title", "text", "more"):
            if source.get(key):
                entry[key] = source[key]["en-US"]
                for file, known in texts.items():       # it.json has "it-IT", pt-BR.json "pt-BR"
                    theirs = next((text for name, text in source[key].items() if file.stem in (name, name.split("-")[0])), None)
                    if theirs:
                        known.update(zip(entry[key], theirs) if key == "more" else [(entry[key], theirs)])
        versions.append(entry)
    save(versions)
    for file, known in texts.items():
        file.write_text(json.dumps(known, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name("languages.py"))], check=True)


if __name__ == "__main__":
    {"release": add_release, "import": take_over}[sys.argv[1]](sys.argv[2])
