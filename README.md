# Isherveer Bhullar — Portfolio

Personal portfolio site, hosted on GitHub Pages: **https://codemastervy.github.io**


The site has two versions on the same domain, with the same pages and the same text:

| | Normal (default) | 3D |
|---|---|---|
| Addresses | `/`, `projects.html`, `resume.html` and so on | The same with `-3d`: `index-3d.html`, `projects-3d.html` |
| Styles and script | `style.css`, `script.js` | `style-3d.css`, `script-3d.js` |

The link decides the version. Every link inside a version stays in it, and the switch at the bottom of each page goes to the same page in the other one. A test checks this.

The 3D home page is a dive through Lake Rotorua. It starts at the surface, climbs to 120 m with a drone, then goes down 45 m to the lake bed, where the projects are. It is made of:

| File | What it is |
|---|---|
| `assets/js/dive.js` | Camera stops, scrolling, the waterline and the final picture |
| `assets/js/air.js`, `assets/js/water.js` | Above and below the surface |
| `assets/js/models.js` | The drone, ROV, statue and the things on the lake bed |
| `assets/scene/`, `assets/app/` | Land, skies, rock, the ROV hull, the statue and the app screens |

There is no build step. Open it through a web server, because browsers block modules on `file://`:

```sh
python3 -m http.server
```

On the 3D home page, add `?sky=day`, `late`, `sunset` or `night` to the address to fix the time of day. Without it, the sky follows the sun over Rotorua.

## Editing

- **Text:** change it in both `page.html` and `page-3d.html`. Projects are the exception, see below.
- **The 3D camera:** change the stop with the same name as the section in `STOPS` in `assets/js/dive.js`.
- **A video:** copy a `.v-card` in `videos.html` and in `videos-3d.html`, and set the Google Drive file ID. The 3D page also needs a still in `assets/videos/`.
- **A project:** edit `projects.html` only. The sync below adds new repos, and copies all the cards to `projects-3d.html`. To write a card by hand, leave out `data-autogen` and the sync will not change its text. Run `python3 scripts/sync_projects.py` to copy it over straight away.
- **A project picture:** add `assets/thumbs/<repo name>.jpg` and the next sync uses it.
- **CSS or `script.js` changes:** raise the `?v=` number in every page so returning visitors get the new file.

If `assets/js/` starts using another part of three.js, rebuild the trimmed copy in `assets/vendor/three.js`. In an empty folder with `three@0.188.0` and `esbuild` installed, list the names after `T.` in `assets/js/*.js` in a file containing `export { ... } from 'three';`, then run `npx esbuild that-file.js --bundle --minify --format=esm --outfile=three.js`. A test fails if a name is missing.

## Credits

Aerial photos and laser heights of Rotorua: [LINZ](https://data.linz.govt.nz), CC BY 4.0, changed in colour and size. Lake outline: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). Skies, rock and lake bed: [Poly Haven](https://polyhaven.com), CC0. Fonts: Anybody and Atkinson Hyperlegible Next, SIL Open Font Licence. 3D: [three.js](https://threejs.org), MIT. The statue was carved from `profile.jpg`. The iPhone screens in `assets/app/` were drawn by the app's own code with sample data, and the watch screens come from its repo. The mascot is the sprite from Floppy Run. The ROV is the real hull from [aquabots-rov-hull](https://github.com/codemastervy/aquabots-rov-hull).

## Tests

```sh
python3 -m unittest discover tests
```

They check the sync script and the pages (broken local links, unbalanced tags, undescribed images). CI runs them on every pull request, and the daily sync runs them before it commits.

## Automated project sync

`projects.html` is the one list of projects. The sync copies its filters and cards to `projects-3d.html`, and the 3D home page hangs one light in the lake for each card. A new repo shows up in all three places.

`projects.html` is not only edited by hand — `.github/workflows/sync-projects.yml` runs `scripts/sync_projects.py` on a daily cron (and can be triggered manually via `workflow_dispatch`). Each run:

1. Calls the GitHub API for all public repos that aren't forks or archived, under `codemastervy` (skipping this repo itself).
2. Compares that list against the repo names already linked from `projects.html` (found by regexing existing `github.com/codemastervy/<name>"` links).
3. For each repo not yet listed, generates a new `.project-card` block (title-cased name, description or a fallback line, creation date, up to 3 tags from topics/language) and inserts it right before the project grid's closing `</div></div></section>` markup.
4. Updates the "Everything N" filter button count to match the new total card count.
5. Copies the filters and cards to `projects-3d.html`.
6. If anything changed, commits both pages directly to `main` as `github-actions[bot]` and pushes — no PR is opened.

Implications for anyone editing this repo:

- Publishing a new public repo on GitHub is often enough on its own to make a project card appear here within a day, with no edit to this repo required.
- The script matches the grid's closing markup as a literal string (`GRID_CLOSE` in `scripts/sync_projects.py`) to know where to insert cards. If `projects.html`'s structure around the closing `</section>` of the project grid changes, the script will raise `SystemExit` instead of silently misplacing cards — so a manual restructure of that section should be paired with a check that the workflow still runs (`gh workflow run sync-projects.yml` or `python3 scripts/sync_projects.py` locally).
- To keep a real repo off the Projects page (e.g. this site's own repo), add its name to `SKIP_REPOS` in `scripts/sync_projects.py`.

