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

    def test_every_page_is_in_the_sitemap(self):
        listed = re.findall(r"<loc>https://codemastervy\.github\.io/([^<]*)</loc>", (ROOT / "sitemap.xml").read_text())
        want = {"" if p.name == "index.html" else p.name for p in PAGES} - {"404.html"}
        self.assertEqual(set(listed), want)


if __name__ == "__main__":
    unittest.main()
