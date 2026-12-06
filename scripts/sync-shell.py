"""Refresh (or check) static shared navigation and footer; no build on Pages."""
import argparse
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ROUTES = {"index": "01 / PRODUCT", "jira-lab": "02 / LIVE DEMO", "wasm-lab": "SQLITE LAB", "manifests": "03 / GUIDES",
          "checkpoint-preview": "ARCHIVE", "run-lab": "ARCHIVE", "incident": "ARCHIVE", "run-control": "ARCHIVE"}
LINKS = [("index", "Workflow", "./index.html#workflow"), ("jira-lab", "Live demo", "./jira-lab.html"),
         ("manifests", "Guides", "./manifests.html")]
ARCHIVE = {"checkpoint-preview", "run-lab", "incident", "run-control"}
CUBE = (ROOT / "cube-glyph.svg").read_text().strip()
MARK = f'<a class="brand" href="./" aria-label="Unboxed home"><span class="cube-mark" aria-hidden="true">{CUBE}</span>unboxed<span class="brand-dot">.</span></a>'
def footer(route):
    return f'''<footer class="product-footer"><div class="wrap console-footer">
  {MARK}
  <span>{'SQLite WebAssembly · sample data only' if route in {'index', 'wasm-lab', 'jira-lab'} else 'Browser simulation · sample data only'}</span>
  <a class="footer-end" href="{'./index.html#explainer' if route in {'wasm-lab','jira-lab'} else './jira-lab.html'}">{'Watch the explainer' if route in {'wasm-lab','jira-lab'} else 'Open live demo'} <span aria-hidden="true">→</span></a>
</div></footer>'''


def current(match):
    return ' aria-current="page"' if match else ''


def header(route):
    links = []
    for key, label, href in LINKS:
        active = key == route or (key == "manifests" and route in ARCHIVE)
        is_page = key == route and route != "index"
        state = current(is_page) if is_page else ' data-section="current"' if active else ''
        links.append(f'<a href="{href}"{state}>{label}</a>')
    return f'''<header class="console-mast"><div class="wrap console-mast-inner">
  <div class="console-brand">{MARK}<span class="console-section" aria-hidden="true">{ROUTES[route]}</span></div>
  <nav class="console-links" aria-label="Product navigation">
    {" ".join(links)}
  </nav>
</div></header>'''


def render(raw, route):
    out, count = re.subn(r"<header\b[^>]*>.*?</header>(?:\s*<nav class=\"guide-links\"[^>]*>.*?</nav>\s*)?", lambda _: header(route), raw, count=1, flags=re.S)
    assert count == 1, route
    out, count = re.subn(r"<footer\b[^>]*>.*?</footer>", lambda _: footer(route), out, count=1, flags=re.S)
    if not count:
        assert route == "run-lab"
        out = out.replace('<dialog id="modal">', footer(route) + '\n<dialog id="modal">', 1)
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    drift = []
    for route in ROUTES:
        path = ROOT / f"{route}.html"
        raw = path.read_text()
        expected = render(raw, route)
        if expected != raw:
            if args.check:
                drift.append(path.name)
            else:
                path.write_text(expected)
    if drift:
        sys.exit("Outdated shared shell: " + ", ".join(drift))
