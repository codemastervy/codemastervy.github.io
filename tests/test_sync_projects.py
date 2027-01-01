"""Tests for scripts/sync_projects.py. Run: python3 -m unittest discover tests"""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import sync_projects as sync  # noqa: E402


def repo(name="new-thing", **kw):
    return {"name": name, "description": "A thing", "created_at": "2026-12-01T00:00:00Z", "fork": False,
            "topics": [], "language": "Python", "homepage": "", **kw}


class SyncTests(unittest.TestCase):
    def setUp(self):
        self.page = (ROOT / "projects.html").read_text(encoding="utf-8")
        self.page_3d = (ROOT / "projects-3d.html").read_text(encoding="utf-8")

    def run_main(self, html, repos):
        with tempfile.TemporaryDirectory() as d:
            page = Path(d) / "projects.html"
            page.write_text(html, encoding="utf-8")
            twin = Path(d) / "projects-3d.html"
            twin.write_text(self.page_3d, encoding="utf-8")
            with mock.patch.object(sync, "PROJECTS_FILE", page), \
                    mock.patch.object(sync, "fetch_repos", return_value=repos), mock.patch("builtins.print"):
                sync.main()
            self.synced_3d = twin.read_text(encoding="utf-8")
            return page.read_text(encoding="utf-8")

    def test_metadata_is_escaped(self):
        card = sync.build_card(repo(description='<script>x</script> & "y"', topics=["<b>"],
                                    homepage='https://a.invalid/" onclick="x'))
        self.assertNotIn("<script>", card)
        self.assertNotIn('" onclick="', card)
        self.assertIn("&lt;script&gt;x&lt;/script&gt; &amp;", card)

    def test_only_https_app_links(self):
        self.assertNotIn("Open the app", sync.build_card(repo(homepage="javascript:alert(1)")))
        self.assertIn("Open the app", sync.build_card(repo(homepage="https://a.invalid/")))

    def test_adds_a_new_repo_once_and_updates_the_counts(self):
        before = self.page.count('<div class="project-card"')
        once = self.run_main(self.page, [repo()])
        self.assertEqual(once.count('<div class="project-card"'), before + 1)
        self.assertIn(f'data-filter="all">Everything <span class="filter-count">{before + 1}</span>', once)
        self.assertEqual(self.run_main(once, [repo()]), once)

    def cards(self, html):
        a, b = sync.card_area(html)
        return html[a:b]

    def test_both_versions_get_the_new_repo(self):
        once = self.run_main(self.page, [repo()])
        self.assertIn('github.com/codemastervy/new-thing"', self.synced_3d)
        self.assertEqual(self.cards(once), self.cards(self.synced_3d))
        # only the cards are shared: each page keeps its own design around them
        self.assertEqual(self.synced_3d.replace(self.cards(self.synced_3d), ""), self.page_3d.replace(self.cards(self.page_3d), ""))

    def test_a_card_edited_by_hand_reaches_the_3d_page(self):
        edited = self.page.replace("<h4>Liquid OS</h4>", "<h4>Liquid OS 2</h4>")
        self.run_main(edited, [])
        self.assertIn("<h4>Liquid OS 2</h4>", self.synced_3d)

    def test_skips_forks_archived_and_this_site(self):
        repos = [repo("a", fork=True), repo("b", archived=True), repo("codemastervy")]
        self.assertEqual(self.run_main(self.page, repos), self.page)

    def test_a_backslash_in_a_description_survives_a_refresh(self):
        page = self.run_main(self.page, [repo()])
        page = self.run_main(page, [repo(description=r"Opens \\server\share \1")])
        self.assertIn(r"<p>Opens \\server\share \1</p>", page)

    def test_hand_written_cards_are_left_alone(self):
        self.assertEqual(self.run_main(self.page, [repo("liquid-os", description="changed")]), self.page)

    def test_the_home_page_can_read_a_synced_card(self):
        """assets/js/dive.js turns each card into a light. It needs these parts of the markup."""
        card = self.run_main(self.page, [repo()]).split('<div class="project-card"')[-1]
        for part in ('data-category="', "<h4>New Thing</h4>", 'href="https://github.com/codemastervy/new-thing"'):
            self.assertIn(part, card)

    def test_long_dashes_become_commas(self):
        self.assertIn("<p>A fan, with Wi-Fi</p>", sync.build_card(repo(description="A fan \u2014 with Wi-Fi")))

    def test_reads_every_page(self):
        pages = {1: [repo(str(i)) for i in range(100)], 2: [repo("last")]}
        with mock.patch.object(sync, "fetch_page", side_effect=lambda p: pages[p]):
            self.assertEqual(len(sync.fetch_repos()), 101)

    def test_titles(self):
        self.assertEqual(sync.title_case("jellyfin-dvd-menus"), "Jellyfin DVD Menus")
        self.assertEqual(sync.title_case("nvr-view"), "NVR View")


if __name__ == "__main__":
    unittest.main()
