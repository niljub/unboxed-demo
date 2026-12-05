# Unboxed Pages

The new landing page and `dashboard.html` demonstrate **whole-application
checkpoints** for a fictional Orders API. Capture sample state, make two writable
forks, run a predefined replay, and compare the baseline and both forks.
A refreshed checkpoint does not change existing forks. Reset or reload to clear
the state. This is a static browser simulation; there is no server, PostgreSQL,
real data, or connection to the private backend.

## Preview

Run `python3 -m http.server 8080` from this directory and open
`http://localhost:8080/`. The demo also works from local files.
CI covers the flow at 320, 393 and 1440 pixels.

## Publish on GitHub Pages
1. Create a separate **public website-only** repository, e.g.
   `unboxed-demo`. GitHub Free supports Pages for public repositories.
   Do not make the private Unboxed platform repository public for this.
2. Commit the contents of this folder (including `.nojekyll`) to the root
   of its `main` branch. Do not copy the backend repository, Git bundle,
   operations configs, or credentials into the Pages repository.
3. In the new repo, go to **Settings → Pages → Build and deployment**.
   Choose **Deploy from a branch**, select **main** and **/(root)**,
   then **Save**.
4. After the Pages deployment finishes, open the URL shown in **Settings →
   Pages** and verify the link from the landing page to the demo.

Official instructions: [Configure a GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Earlier demo

`run-lab.html` keeps the previous SQL-focused operations console and its
role, approvals, logs, configuration, and export flows. The original
`dashboard.html#postgres` and `dashboard.html#rehearsal` links redirect there.

## Shared interface

The six routes share the same static masthead, footer, theme picker, and CRT
component styles. After editing navigation in `scripts/sync-shell.py`, run
`python3 scripts/sync-shell.py` and commit the regenerated pages.
`python3 scripts/sync-shell.py --check` detects markup drift without modifying files.

The navigation uses the cube in `cube-glyph.svg` and colors it with the active
preset. `mark.svg` is the CRT Green favicon. The interactive walkthrough uses
HTML nodes and the same theme tokens as the workspace; `checkpoint-drawing.svg`
is its standalone, static counterpart.
