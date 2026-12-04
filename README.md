# Unboxed Pages

The front page and dashboard lead with **Postgres branch**: a synthetic baseline fails at 65, the candidate passes at 40, and both simulate cleanup. `dashboard.html#postgres` opens the request dialog without submitting a job. No PostgreSQL server, repository checkout, or production data runs on this site. The local pilot is different: it uses a real disposable database with bundled synthetic data.
Public-facing Unboxed landing page and browser-only demonstration. The demo
uses fictional data. It requires no sign-in, secrets, network calls, Go server,
or Podman. No real workloads run here. The private platform source is not
included in this publication directory.

## Preview
Open `index.html` in a browser to view the landing page. Or run
`python3 -m http.server 8080` from this directory and open
`http://localhost:8080/`. To try the workflow, open the demo, select an
approved template, launch a sample run, and then switch between Developer,
Operator, and Viewer.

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

## Operations console

Open `dashboard.html` for the full interactive demo. It includes eight navigation sections, fictional run history, filters, template YAML downloads, independent approval and role switching, simulated execution with logs, cancellation, and JSON evidence export. The dashboard keeps state in page memory; reset or reload restores the initial fixtures. Planned resources are marked and cannot be launched. No external service or real infrastructure is connected. The original demos remain available.
