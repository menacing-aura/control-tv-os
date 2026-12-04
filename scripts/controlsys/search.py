"""Universal Search, local files part: names under the media folders (common.media_roots) that match.

GET /sys/search?q=beach -> {"results": [{"name", "path", "kind", "folder"}]}. Hidden files are skipped,
at most 5 folders deep and 6000 entries are looked at, and at most 40 results come back.
"""
import os
from pathlib import Path

from .common import kind_of, media_roots

MAX_SEEN = 6000
MAX_RESULTS = 40


def find(phrase, roots=None):
    words = [word for word in phrase.casefold().split() if word]
    if not words:
        return []
    results, seen = [], 0
    for root in roots or media_roots():
        for folder, dirs, files in os.walk(root):
            depth = len(Path(folder).relative_to(root).parts)
            dirs[:] = sorted(d for d in dirs if not d.startswith(".")) if depth < 5 else []
            for name in sorted([*dirs, *files]):
                if name.startswith("."):
                    continue
                seen += 1
                if all(word in name.casefold() for word in words):
                    path = Path(folder) / name
                    results.append({"name": name, "path": str(path), "kind": kind_of(path), "folder": str(Path(folder))})
                    if len(results) >= MAX_RESULTS:
                        return results
                if seen >= MAX_SEEN:
                    return results
    return results


def get(query):
    phrase = (query.get("q") or [""])[0][:100]
    return 200, {"ok": True, "query": phrase, "results": find(phrase), "roots": [str(root) for root in media_roots()]}
