"""Checks on the pages themselves: broken local links, missing basics, unbalanced tags."""
import base64
import hashlib
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = sorted(ROOT.glob("*.html"))
VOID = {"meta", "link", "img", "br", "hr", "input"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack, self.tags, self.ids, self.errors = [], [], [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if "id" in a:
            self.ids.append(a["id"])
        if tag not in VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if not self.stack or self.stack.pop() != tag:
            self.errors.append(f"unexpected </{tag}> at {self.getpos()}")


def load(path):
    p = Page()
    p.feed(path.read_text(encoding="utf-8"))
    return p


class PageTests(unittest.TestCase):
    def test_tags_are_balanced_and_ids_unique(self):
        for path in PAGES:
            p = load(path)
            self.assertEqual((p.errors, p.stack), ([], []), path.name)
            self.assertEqual(len(p.ids), len(set(p.ids)), path.name)

    def test_local_links_and_images_exist(self):
        for path in PAGES:
            for _, a in load(path).tags:
                url = (a.get("href") or a.get("src") or "").split("#")[0].split("?")[0]
                if url and url != "/" and not re.match(r"[a-z]+:", url):
                    self.assertTrue((ROOT / url.lstrip("/")).is_file(), f"{path.name}: {url}")

    def test_security_policy_allows_only_our_own_code(self):
        for path in PAGES:
            text = path.read_text(encoding="utf-8")
            policy = [a["content"] for t, a in load(path).tags if a.get("http-equiv") == "Content-Security-Policy"]
            self.assertEqual(len(policy), 1, path.name)
            if "<script" in text:
                self.assertLess(text.index("Content-Security-Policy"), text.index("<script"), path.name)
            for code in re.findall(r"<script>(.*?)</script>", text, re.S):
                digest = base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()
                self.assertIn(f"'sha256-{digest}'", policy[0], f"{path.name}: update the fingerprint of the inline script")
            for tag, a in load(path).tags:
                self.assertFalse([k for k in a if k.startswith("on")], f"{path.name}: <{tag}> has inline code, which is blocked")

    def test_images_and_frames_are_described(self):
        for path in PAGES:
            for tag, a in load(path).tags:
                if tag == "img":
                    self.assertTrue(a.get("alt"), path.name)
                if tag == "iframe":
                    self.assertTrue(a.get("title"), path.name)

    def test_new_tabs_cannot_reach_back(self):
        for path in PAGES:
            for _, a in load(path).tags:
                if a.get("target") == "_blank":
                    self.assertIn("noopener", a.get("rel") or "", path.name)

    def test_scene_files_and_imports_exist(self):
        """Everything assets/js/ asks for by name is in the repo, and imports only what the bundled three.js exports."""
        for path in sorted((ROOT / "assets/js").glob("*.js")):
            code = path.read_text(encoding="utf-8")
            for url in re.findall(r"'(assets/[\w./-]+\.\w+)'", code):
                self.assertTrue((ROOT / url).is_file(), f"{path.name}: {url}")
            for name in re.findall(r"(?:texture|heights)\((?:small \? )?'([\w.-]+)'", code):
                self.assertTrue((ROOT / "assets/scene" / name).is_file(), f"{path.name}: {name}")
            for src in re.findall(r"from '(\.[^']+)'", code):
                self.assertTrue((path.parent / src).is_file(), f"{path.name}: {src}")
        exported = (ROOT / "assets/vendor/three.js").read_text(encoding="utf-8").rsplit("export{", 1)[1]
        for path in (ROOT / "assets/js").glob("*.js"):
            for name in set(re.findall(r"\bT\.([A-Z]\w+)", path.read_text(encoding="utf-8"))):
                self.assertRegex(exported, rf"\b{name}\b", path.name)

    def test_files_are_where_the_domain_can_serve_them(self):
        """isherveer.dpdns.org only passes on top-level files and the assets folder. Anything else is a 404 there."""
        for path in PAGES:
            for tag, a in load(path).tags:
                url = ((a.get("src") if tag != "a" else None) or (a.get("href") if tag == "link" else None) or "").split("?")[0].lstrip("/")
                if url and not re.match(r"[a-z]+:", url):
                    self.assertTrue("/" not in url or url.startswith("assets/"), f"{path.name}: {url}")

    def test_every_stop_in_the_dive_has_a_section(self):
        page, code = (ROOT / "index-3d.html").read_text(encoding="utf-8"), (ROOT / "assets/js/dive.js").read_text(encoding="utf-8")
        for stop in re.findall(r'data-stop="(\w+)"', page):
            self.assertRegex(code, rf"\b{stop}: (?:\{{|beside)", stop)

    def test_the_two_versions_stay_apart(self):
        """Every page has a -3d twin. Links stay in the version you are in, except the switch to the twin."""
        normal = {p.name for p in PAGES if not p.stem.endswith("-3d")} - {"404.html"}
        self.assertEqual({p.name for p in PAGES if p.stem.endswith("-3d")}, {n.replace(".html", "-3d.html") for n in normal})
        for path in PAGES:
            if path.name == "404.html":
                continue
            is_3d = path.stem.endswith("-3d")
            twin = path.name.replace("-3d.html", ".html") if is_3d else path.name.replace(".html", "-3d.html")
            links = [(a["href"].split("#")[0], "data-version" in a) for t, a in load(path).tags if t == "a" and re.match(r"[\w-]+\.html", a.get("href") or "")]
            self.assertEqual([href for href, switch in links if switch], [twin], path.name)
            for href, switch in links:
                if not switch:
                    self.assertEqual(href.endswith("-3d.html"), is_3d, f"{path.name}: {href}")

    def test_both_versions_list_the_same_projects(self):
        cards = [re.findall(r'<div class="project-card".*?\n          </div>', (ROOT / f).read_text(encoding="utf-8"), re.S) for f in ("projects.html", "projects-3d.html")]
        self.assertEqual(cards[0], cards[1])

    def test_every_page_is_in_the_sitemap(self):
        listed = re.findall(r"<loc>https://codemastervy\.github\.io/([^<]*)</loc>", (ROOT / "sitemap.xml").read_text())
        # The 3D pages say the same things, so search engines are pointed at the normal ones.
        want = {"" if p.name == "index.html" else p.name for p in PAGES if not p.stem.endswith("-3d")} - {"404.html"}
        self.assertEqual(set(listed), want)


if __name__ == "__main__":
    unittest.main()
