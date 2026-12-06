const {test,expect}=require("@playwright/test");
test("dashboard replay, independent approval and role restrictions",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8080/run-lab.html");
  await expect(page.getByRole("heading",{name:"Overview",exact:true})).toBeVisible();
  await page.locator("[data-page=templates]").click();
  await expect(page.getByRole("heading",{name:"Run templates",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"View YAML"}).first().click();
  await expect(page.locator("#yaml-content")).toContainText("kind: RunTemplate");
  await page.getByRole("button",{name:"Close dialog"}).click();
  await page.getByRole("button",{name:"Request run",exact:true}).nth(1).click();
  await page.getByRole("button",{name:"Submit request"}).click();
  await expect(page.getByRole("heading",{name:"UBX-046 · Incident replay"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Approve",exact:true})).toBeDisabled();
  await page.getByRole("button",{name:"Resolved plan"}).click();
  await expect(page.locator("pre")).toContainText("approval_required");
  await page.locator("#role").selectOption("operator");
  await page.getByRole("button",{name:"Approve",exact:true}).click();
  await page.getByRole("button",{name:"Output logs"}).click();
  await expect(page.locator("#log-output")).toContainText("INCIDENT REPRODUCED",{timeout:10000});
  await expect(page.locator("#log-output")).toContainText("cleanup: cleaned");
  await page.locator("#role").selectOption("developer");
  await page.locator("[data-page=runs]").click();
  await page.getByRole("button",{name:"+ New run"}).click();
  await page.locator("#new-mode").selectOption("patched");
  await page.getByRole("button",{name:"Submit request"}).click();
  await expect(page.locator("#log-output")).toContainText("Regression passed",{timeout:10000});
  await expect(page.locator("#log-output")).toContainText("Exit code: 0");
  await page.locator("#role").selectOption("observer");
  await expect(page.getByText("No runs match your view.")).toBeVisible();
  await expect(page.getByRole("button",{name:"+ New run"})).toBeDisabled();
  await page.locator("#role").selectOption("operator");
  await page.locator("#search").fill("INC-1234");
  await expect(page.getByRole("button",{name:"UBX-046"})).toBeVisible();
  await expect(page.getByRole("button",{name:"UBX-047"})).toHaveCount(0);
  for(const [id,name] of [["datasets","Datasets"],["policies","Policies"],["runners","Runners"],["audit","Audit trail"],["approvals","Approvals"]]){
    await page.locator("[data-page="+id+"]").click();
    await expect(page.getByRole("heading",{name,exact:true})).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("mobile navigation and download",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("http://127.0.0.1:8080/run-lab.html");
  await page.getByRole("button",{name:"More",exact:true}).click();
  await page.getByRole("button",{name:"Run templates",exact:true}).click();
  await page.getByRole("button",{name:"View YAML"}).first().click();
  const promise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download YAML"}).click();
  expect((await promise).suggestedFilename()).toBe("quick-replay.yaml");
  await page.getByRole("button",{name:"Close dialog"}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});

for (const width of [320, 393, 1440]) {
  test(`shared product navigation and theme at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    for (const route of ["index","dashboard","run-lab","incident","manifests","demo"]) {
      await page.goto(`http://127.0.0.1:8080/${route}.html`);
      const nav = page.getByRole("navigation",{name:"Product navigation",exact:true});
      await expect(nav.getByRole("link")).toHaveText(["Workflow","Workspace","Run lab","Guides"]);
      await expect(page.getByLabel("Theme picker")).toBeVisible();
      if (route==="run-lab" && width<=680) {
        await expect(page.getByRole("navigation",{name:"Workspace",exact:true})).toBeVisible();
      }
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--mint").trim().toLowerCase())).toBe("#56ff00");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.goto("http://127.0.0.1:8080/run-lab.html#postgres");
    await expect(page.getByRole("heading",{name:"Request a run",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Close dialog"}).click();
    if(width<=680) {
      await page.getByRole("button",{name:"More",exact:true}).click();
      await page.getByRole("navigation",{name:"Product guides",exact:true})
        .getByRole("link",{name:"YAML examples",exact:true}).click();
    } else {
      await expect(page.locator(".phone-guides")).toBeHidden();
      await page.getByRole("navigation",{name:"Product navigation",exact:true})
        .getByRole("link",{name:"Guides",exact:true}).click();
    }
    await expect(page.locator("pre")).toContainText("runDefaults:");
  });
}

test("phone approval flow keeps the bottom navigation and logs usable",async({page})=>{
  await page.setViewportSize({width:360,height:720});
  await page.goto("http://127.0.0.1:8080/run-lab.html");
  const nav=page.getByRole("navigation",{name:"Workspace",exact:true});
  await nav.getByRole("button",{name:"More",exact:true}).click();
  await expect(page.locator("#more-nav")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#more-nav")).toBeHidden();
  await expect(nav.getByRole("button",{name:"More",exact:true})).toBeFocused();
  await page.getByRole("button",{name:"+ New run",exact:true}).click();
  await page.locator("#new-template").selectOption("incident-replay");
  await page.locator("#new-ticket").fill("INC-1234");
  await page.getByRole("button",{name:"Submit request",exact:true}).click();
  await page.locator("#role").selectOption("operator");
  await nav.getByRole("button",{name:/Approvals/}).click();
  const request=page.getByRole("row").filter({hasText:"UBX-046"});
  await expect(request).toContainText("INC-1234");
  await request.getByRole("button",{name:"Review",exact:true}).click();
  await page.getByRole("button",{name:"Approve",exact:true}).click();
  await expect(page.locator("#log-output")).toContainText("INCIDENT REPRODUCED",{timeout:10000});
  expect(await nav.evaluate(n=>getComputedStyle(n).position)).toBe("fixed");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("Postgres baseline, next revision and fresh rerun need no ticket",async({page})=>{
  await page.setViewportSize({width:393,height:852});
  await page.goto("http://127.0.0.1:8080/run-lab.html#postgres");
  await expect(page.locator("#new-template")).toHaveValue("postgres-branch");
  await expect(page.locator("#new-ticket")).toBeHidden();
  await page.getByRole("button",{name:"Submit request",exact:true}).click();
  await expect(page.locator("#log-output")).toContainText("Computed total: 65",{timeout:10000});
  await expect(page.getByRole("button",{name:"Approve",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Try the candidate",exact:true}).click();
  await expect(page.locator("#new-mode")).toHaveValue("patched");
  await page.getByRole("button",{name:"Submit request",exact:true}).click();
  await expect(page.locator("#log-output")).toContainText("Computed total: 40",{timeout:10000});
  await expect(page.locator("#log-output")).toContainText("cleanup: cleaned");
  await page.getByRole("button",{name:"Run again",exact:true}).click();
  await expect(page.locator("#new-mode")).toHaveValue("patched");
  await page.getByRole("button",{name:"Submit request",exact:true}).click();
  await expect(page.getByRole("heading",{name:"UBX-048 · Postgres branch",exact:true})).toBeVisible();
  await expect(page.locator("#log-output")).toContainText("New writable PostgreSQL branch ready",{timeout:10000});
});

test("mobile release rehearsal compares both revisions and records cleanup", async ({page}) => {
  await page.setViewportSize({width:320,height:760});
  await page.goto("http://127.0.0.1:8080/run-lab.html#rehearsal");
  await expect(page.locator("#new-template")).toHaveValue("release-rehearsal");
  await expect(page.locator("#new-mode")).toBeHidden();
  await expect(page.locator("#new-ticket")).toBeHidden();
  await page.getByRole("button",{name:"Submit request",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Fix verified",exact:true})).toBeVisible({timeout:10000});
  await expect(page.getByRole("heading",{name:"Baseline · Failed check"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Candidate · Passed"})).toBeVisible();
  await expect(page.locator(".rehearsal-results")).toContainText("cleanup: cleaned");
  await expect(page.getByRole("button",{name:"Approve",exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button",{name:"Run again",exact:true}).click();
  await expect(page.locator("#new-template")).toHaveValue("release-rehearsal");
});

for(const width of [320,393,1440]){
 test(`checkpoint isolation, reset and read-only state at ${width}px`,async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.setViewportSize({width,height:900});
  await page.goto("http://127.0.0.1:8080/index.html");
  await expect(page.getByRole("heading",{name:"Fork the whole app."})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.getByRole("link",{name:"Open checkpoint workspace"}).click();
  await expect(page.getByRole("heading",{name:"Checkpoint workspace"})).toBeVisible();
  await expect(page.getByRole("button",{name:/Run on fork/})).toBeDisabled();
  await expect(page.locator("#checkpoint-details")).toContainText("rules v3");
  const create=page.getByRole("button",{name:/Create fork/});
  await create.click();await create.click();
  await expect(create).toBeDisabled();
  await page.getByLabel("Target fork").selectOption("Fork A");
  const run=page.getByRole("button",{name:/Run on fork/});
  await run.click();
  await expect(page.locator("#proof-label")).toHaveText("VERIFIED IN DEMO");
  await expect(page.locator("#route-verify")).toContainText("Isolation verified");
  const comparison=page.locator("#comparison");
  await expect(comparison.locator("div").nth(0)).toContainText("4 orders · 120 credits");
  await expect(comparison.locator("div").nth(1)).toContainText("5 orders · 150 credits");
  await expect(comparison.locator("div").nth(2)).toContainText("4 orders · 120 credits");
  await expect(comparison.locator("div").nth(1)).toContainText("+1 order · +30 credits");
  await expect(comparison.locator("[data-outcome=changed] .delta-label")).toHaveCSS("background-color","rgb(255, 114, 0)");
  await expect(comparison.locator("div").nth(2)).toContainText("No change in this run");
  await run.click();
  await expect(page.getByRole("heading",{name:"Batch already applied"})).toBeVisible();
  await page.getByRole("button",{name:"Reset fork a"}).click();
  await expect(comparison.locator("div").nth(1)).toContainText("4 orders · 120 credits");
  await page.getByLabel("Job",{exact:true}).selectOption("inspect");
  await run.click();
  await expect(page.getByRole("heading",{name:"Environment check completed"})).toBeVisible();
  await page.getByRole("button",{name:"Delete fork b"}).click();
  await expect(create).toBeEnabled();
  await page.getByLabel("Sample capture").selectOption("CP-020");
  await create.click();
  await expect(comparison.locator("div").nth(2)).toContainText("3 orders · 95 credits");
  await page.getByRole("button",{name:"Reset demo"}).click();
  await expect(page.locator("#fork-count")).toHaveText("0 / 2");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(errors).toEqual([]);
 });
}
test("existing deep link still opens the earlier rehearsal demo",async({page})=>{
 await page.goto("http://127.0.0.1:8080/dashboard.html#rehearsal");
 await expect(page).toHaveURL(/run-lab\.html#rehearsal$/);
 await expect(page.locator("#new-template")).toHaveValue("release-rehearsal");
});

test("publishing a refreshed checkpoint does not rebase existing forks",async({page})=>{
 await page.goto("http://127.0.0.1:8080/dashboard.html");
 const create=page.getByRole("button",{name:/Create fork/});
 await create.click();
 await page.getByRole("button",{name:"Capture sample state"}).click();
 await expect(page.getByLabel("Sample capture")).toHaveValue("CP-022");
 await expect(page.locator("#checkpoint-details")).toContainText("rules v4");
 await create.click();
 await expect(page.locator("#forks article").nth(0)).toContainText("CP-021");
 await expect(page.locator("#forks article").nth(1)).toContainText("CP-022");
 await page.getByLabel("Target fork").selectOption("Fork A");
 await page.getByRole("button",{name:/Run on fork/}).click();
 await expect(page.locator("#proof-label")).toHaveText("WAITING");
 await expect(page.locator("#proof-note")).toContainText("same checkpoint");
});

test("CRT Green uses pure black and full-bright terminal actions",async({page})=>{
  const color=id=>page.locator(id).evaluate(node=>getComputedStyle(node).color);
  await page.goto("http://127.0.0.1:8080/index.html");
  await expect(page.locator("body")).toHaveCSS("background-color","rgb(0, 0, 0)");
  await expect(page.getByRole("figure",{name:"Checkpoint preview"})).toBeVisible();
  await expect(page.locator(".map-source")).toContainText("SQLite");
  await expect(page.locator(".hero-aside .primary")).toHaveCSS("background-color","rgb(86, 255, 0)");
  await page.getByRole("link",{name:"Open checkpoint workspace"}).click();
  await expect(page.locator(".work-grid .cp-panel").first()).toHaveCSS("background-color","rgb(5, 8, 5)");
  expect(await color(".cp-source .tag")).toBe("rgb(86, 255, 0)");
  await expect(page.locator("#proof-label")).not.toHaveCSS("background-color","rgb(86, 255, 0)");
  const fork=page.getByRole("button",{name:/Create fork/});
  await fork.click();await fork.click();
  await page.getByLabel("Target fork").selectOption("Fork A");
  await page.getByRole("button",{name:/Run on fork/}).click();
  await expect(page.locator("#proof-label")).toHaveCSS("background-color","rgb(86, 255, 0)");
});

for(const width of [320,1440]){
 test(`the landing cutaway tells the fork and replay story at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto("http://127.0.0.1:8080/index.html");
  const controls=page.getByRole("group",{name:"Checkpoint walkthrough"});
  await expect(controls.getByRole("button",{name:/Capture/})).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("[data-preview-total]").nth(1)).toHaveText("Not created");
  await controls.getByRole("button",{name:/Fork/}).click();
  await expect(page.locator("#drawing-outcome")).toHaveText("Two independent writable copies.");
  await expect(page.locator("[data-preview-total]").nth(1)).toHaveText("4 orders");
  await controls.getByRole("button",{name:/Replay/}).press("Space");
  await expect(page.locator("#drawing-outcome")).toHaveText("Fork A changed. Fork B didn’t.");
  await expect(page.locator("[data-preview-total]").nth(1)).toHaveText("5 orders · +1");
  await expect(page.locator("[data-preview-total]").nth(2)).toHaveText("4 orders");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 });
}

test("twenty presets change the full palette and persist onto the dashboard",async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto("http://127.0.0.1:8080/index.html");
  await expect(page.locator("header .brand .cube-mark svg path")).toBeVisible();
  const theme=page.getByLabel("Theme picker",{exact:true});
  const workflow=page.getByRole("link",{name:"Workflow"});
  expect((await theme.boundingBox()).x).toBeLessThan((await workflow.boundingBox()).x);
  await theme.click();
  const colors=page.locator(".theme-option");
  await expect(colors).toHaveCount(20);
  await page.getByRole("button",{name:"Reverse Lime",exact:true}).click();
  await expect(page.locator("body")).toHaveCSS("background-color","rgb(145, 255, 0)");
  await expect(page.getByRole("button",{name:"Reverse Lime",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.keyboard.press("Escape");
  await expect(theme).toBeFocused();
  await expect(page.locator(".theme-panel")).toBeHidden();
  await page.getByRole("link",{name:"Open checkpoint workspace"}).click();
  await expect(page.locator("body")).toHaveCSS("background-color","rgb(145, 255, 0)");
  await expect(page.locator("header .brand .cube-mark svg path")).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-checkpoint-theme","reverse-lime");
  await theme.click();
  await expect(page.getByRole("button",{name:"Reverse Lime",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"CRT Green",exact:true}).click();
  await page.getByRole("button",{name:"Done",exact:true}).click();
  await expect(page.locator("body")).toHaveCSS("background-color","rgb(0, 0, 0)");
});

test("the preset picker fits a narrow mobile header",async({page})=>{
  await page.setViewportSize({width:320,height:710});
  await page.goto("http://127.0.0.1:8080/index.html");
  await page.getByLabel("Theme picker").click();
  await expect(page.getByRole("heading",{name:"Terminal presets"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button",{name:"DOS Blue",exact:true}).click();
  await expect(page.locator("body")).toHaveCSS("background-color","rgb(0, 0, 139)");
  await page.getByRole("button",{name:"Done",exact:true}).click();
  await page.getByRole("group",{name:"Checkpoint walkthrough"}).getByRole("button",{name:/Replay/}).click();
  await expect(page.locator("#drawing-outcome")).toContainText("Fork A changed");
});

test("flat CRT panels and self-hosted typography on every route", async ({page})=>{
  const base="http://127.0.0.1:8080";
  const routes={
    "index":".map-source,.map-fork,.steps article",
    "dashboard":".cp-panel",
    "run-lab":".panel,.stat",
    "incident":".sim .panel",
    "manifests":".doc pre",
    "demo":".playground .panel",
  };
  for (const width of [320,393,1440]) {
    await page.setViewportSize({width,height:900});
    for (const [route,selector] of Object.entries(routes)) {
      await page.goto(`${base}/${route}.html`);
      const design=await page.evaluate(async selector=>{
        const faces=await document.fonts.load('600 18px "IBM Plex Mono"');
        const panel=document.querySelector(selector);
        return {
          font: getComputedStyle(document.querySelector("h1")).fontFamily,
          loaded: faces.length===1 && faces[0].status==="loaded",
          flat: !!panel && [...document.querySelectorAll(selector)].every(el=>getComputedStyle(el).backgroundImage==="none"),
          scrollWidth: document.documentElement.scrollWidth,
          theme: document.documentElement.dataset.checkpointTheme,
        };
      },selector);
      expect(design).toMatchObject({loaded:true,flat:true,theme:"crt-green"});
      expect(design.font).toContain("IBM Plex Mono");
      expect(design.scrollWidth).toBeLessThanOrEqual(width);
    }
  }
  await page.goto(base+"/index.html");
  await page.getByLabel("Theme picker").click();
  await page.getByRole("button",{name:"Amber CRT",exact:true}).click();
  await page.goto(base+"/manifests.html");
  await expect(page.locator("html")).toHaveAttribute("data-checkpoint-theme","crt-amber");
});

test("the shared shell links the workspace, run lab, and guides without resetting the theme",async({page})=>{
  await page.setViewportSize({width:393,height:860});
  await page.goto("http://127.0.0.1:8080/");
  await page.getByLabel("Theme picker").click();
  await page.getByRole("button",{name:"Amber CRT",exact:true}).click();
  await page.getByRole("button",{name:"Done",exact:true}).click();
  const nav=page.getByRole("navigation",{name:"Product navigation"});
  for(const [label,route] of [["Workspace","dashboard"],["Run lab","run-lab"],["Guides","manifests"]]){
    const link=nav.getByRole("link",{name:label,exact:true});
    await link.click();
    await expect(link).toHaveAttribute("aria-current","page");
    await expect(page).toHaveURL(new RegExp(route+"\\.html$"));
    await expect(page.locator("html")).toHaveAttribute("data-checkpoint-theme","crt-amber");
  }
  const guides=page.getByRole("navigation",{name:"Guides",exact:true});
  await guides.getByRole("link",{name:"Incident replay"}).click();
  await expect(page.getByRole("heading",{name:"Reproduce an incident."})).toBeVisible();
  await guides.getByRole("link",{name:"Run control"}).click();
  await expect(page.getByRole("heading",{name:"Run control."})).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-checkpoint-theme","crt-amber");
});

test("the cube and checkpoint schematic track the active palette",async({page})=>{
  const origin="http://127.0.0.1:8080";
  for(const width of [320,393,1440]){
    await page.setViewportSize({width,height:900});
    await page.goto(origin+"/");
    const logo=page.locator(".console-mast .cube-mark path");
    await expect(logo).toHaveCSS("stroke","rgb(86, 255, 0)");
    await page.getByRole("button",{name:/Replay/}).click();
    const [a,b]=["a","b"].map(key=>page.locator(`.map-fork[data-fork=${key}]`));
    await expect(a).toContainText("CHANGED");
    await expect(a).toContainText("5 orders · +1");
    await expect(b).toContainText("UNCHANGED");
    await expect(b).toContainText("4 orders");
    await expect(a.locator(".map-status")).toHaveCSS("background-color","rgb(255, 114, 0)");
    await expect(page.locator(".map-source .map-total")).toHaveText("4 orders");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByLabel("Theme picker").click();
  await page.getByRole("button",{name:"Amber CRT",exact:true}).click();
  await expect(page.locator(".console-mast .cube-mark path")).toHaveCSS("stroke","rgb(255, 176, 0)");
  await expect(page.locator(".map-source")).toHaveCSS("border-top-color","rgb(255, 176, 0)");
  await page.getByRole("button",{name:"Done",exact:true}).click();
  await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Workspace"}).click();
  await expect(page.locator(".console-mast .cube-mark path")).toHaveCSS("stroke","rgb(255, 176, 0)");
  const favicon=await page.locator('link[rel=icon]').getAttribute("href");
  expect(await (await page.request.get(new URL(favicon,page.url()).href)).text()).toContain("#56ff00");
});

// CI invokes this entry point; include real browser runtime regression tests.
require("./wasm-lab.checks.cjs");

test("the explainer plays on demand and has a readable transcript", async ({page}) => {
  await page.setViewportSize({width:393, height:844});
  await page.goto("http://127.0.0.1:8080/#explainer");
  const player = page.locator("#explainer video");
  await expect(player).toBeVisible();
  expect(await player.evaluate(v => v.controls && v.paused && !v.autoplay)).toBe(true);
  await player.evaluate(v => { v.muted = true; return v.play(); });
  await expect.poll(() => player.evaluate(v => v.currentTime)).toBeGreaterThan(.1);
  expect(await player.evaluate(v => v.duration)).toBeCloseTo(27,0);
  await page.locator(".explainer-transcript summary").click();
  await expect(page.locator(".explainer-transcript ol")).toContainText("synthetic data");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
});

test("the motion walkthrough is opt-in and manual steps still work with reduced motion", async ({page}) => {
  await page.goto("http://127.0.0.1:8080/");
  await expect(page.locator(".checkpoint-preview")).toHaveAttribute("data-stage","capture");
  await page.getByRole("button",{name:"Play walkthrough"}).click();
  await expect(page.locator(".checkpoint-preview")).toHaveAttribute("data-stage","replay",{timeout:7500});
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.getByRole("button",{name:"Play walkthrough"})).toBeHidden();
  await page.getByRole("button",{name:"02 Fork"}).click();
  await expect(page.locator(".checkpoint-preview")).toHaveAttribute("data-stage","fork");
  expect(await page.locator(".checkpoint-preview").getAttribute("data-motion")).toBeNull();
});
