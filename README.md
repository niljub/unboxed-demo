# Unboxed Pages

The landing page introduces application checkpoints. The **live demo** restores
a fictional Orders checkpoint into two independent, writable SQLite databases,
then replays a job and compares the results. It runs in your browser using
synthetic data and never connects to the private Unboxed backend.

## Preview

Run `python3 -m http.server 8080` from this directory and open
`http://localhost:8080/`. Serve over localhost or HTTPS so the worker and WebAssembly can load.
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

The older simulations are linked under **Earlier prototypes** in Guides:
the checkpoint preview, operations run lab, incident replay, and run control.
`dashboard.html` and `demo.html` now open the live demo. The operations console's original
`dashboard.html#postgres` and `dashboard.html#rehearsal` links redirect there.

## Shared interface

Product and archive pages share the same static masthead, footer, and fixed CRT Green styles. After editing navigation in `scripts/sync-shell.py`, run
`python3 scripts/sync-shell.py` and commit the regenerated pages.
`python3 scripts/sync-shell.py --check` detects markup drift without modifying files.

The navigation uses the cube in `cube-glyph.svg` and uses a fixed green stroke. `mark.svg` is the CRT Green favicon. The interactive walkthrough uses
HTML nodes and the same theme tokens as the workspace; `checkpoint-drawing.svg`
is its standalone, static counterpart.

## Real browser checkpoint lab

Open `wasm-lab.html` through an HTTPS static host or localhost. This lab is separate
from the older checkpoint UI simulation. It loads a vendored SQLite WebAssembly
binary into a dedicated browser worker. No server, CDN, account, hidden runner,
or cross-origin isolation headers are needed to play.

1. Restore Fork A and Fork B from the same raw SQLite snapshot. Each gets its
   own database instance and copy of each attachment.
2. Replay an order. The worker runs a parameterized SQLite transaction and writes
   a separate JSON attachment. The card fingerprints cover the pinned fixture
   recipe, the database export, and the verified attachment hashes.
3. Try a mismatched attachment. The worker rejects it and rolls back; compare the
   fingerprints. Read the latest attachment or reset either fork.
   
This is a synthetic, in-memory Orders service, accessed through worker messages
rather than a public HTTP endpoint. Refreshing the page discards both forks.
It does not run the private Unboxed backend or demonstrate process isolation,
a production backup, an arbitrary image, or multi-user access.

The checked-in `vendor/sql-wasm.js` and `vendor/sql-wasm.wasm` are from
[sql.js 1.17.0](https://www.npmjs.com/package/sql.js/v/1.17.0), with its license
in `vendor/sql.js-LICENSE`. The specific npm archive was verified against its
published SHA-512 integrity value before extracting the two assets.

## Motion and explainer

The animated landing walkthrough is optional. Its step buttons still work
with reduced motion. The short silent MP4 uses on-screen text and has a written
transcript on the landing page. Rebuild the MP4 and poster with
`python3 scripts/render-explainer.py` (Pillow, DejaVu Sans Mono, FFmpeg).

## Jira-style private and release UAT demo

Open `jira-lab.html` over localhost or HTTPS. A synthetic scanner batch contains
two findings routed to one team using a tiny synthetic asset lookup. The baseline
creates two Jira-style tickets on retry. Private UAT runs the fixed preprocessor
against the same checkpoint and creates one. Release UAT starts from a separate
copy of that checkpoint, reuses the exact fixed preprocessor variant and adds a
new detail-view variant. Inspect the tickets, findings, and pinned fingerprints.
Reset discards only the selected environment's writes.

The worker uses two real SQLite databases per fork, but it does not boot Jira,
production services, or a separately deployed frontend. Fingerprints refer to
bundled demo variants, not OCI images or Git revisions. The whole demo is
synthetic, in memory, and needs no credentials.

For a real integration pilot, Atlassian publishes the
[Jira Software Data Center container](https://hub.docker.com/r/atlassian/jira-software/)
and [guidance for non-production test environments](https://confluence.atlassian.com/adminjiraserver/creating-a-test-environment-for-jira-966063324.html).
Use a separately licensed, private non-production instance and synthetic payloads
first. Keep production credentials and integrations out of the fork. The first
adapter acceptance test is to create a ticket using the
[Jira REST API](https://developer.atlassian.com/server/jira/platform/jira-rest-api-example-create-issue-7897248/),
retry the batch without a duplicate, and map that ticket back to both findings.
