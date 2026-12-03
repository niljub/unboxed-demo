const {test,expect}=require("@playwright/test");
test("dashboard replay, independent approval and role restrictions",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8080/dashboard.html");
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
  await page.goto("http://127.0.0.1:8080/dashboard.html");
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
    for (const route of ["index","dashboard","incident","manifests","demo"]) {
      await page.goto(`http://127.0.0.1:8080/${route}.html`);
      const nav = page.getByRole("navigation",{name:"Product navigation",exact:true});
      if (route==="dashboard" && width<=680) {
        await expect(page.getByRole("navigation",{name:"Workspace",exact:true})).toBeVisible();
        await expect(nav).toBeHidden();
      } else {
        await expect(nav.getByRole("link")).toHaveCount(4);
        await expect(nav.getByRole("link",{name:/Open dashboard/})).toBeVisible();
      }
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--mint").trim())).toBe("#6af2b8");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.goto("http://127.0.0.1:8080/index.html");
    await page.getByRole("link",{name:"Open the dashboard",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Overview",exact:true})).toBeVisible();
    if(width<=680) await page.getByRole("button",{name:"More",exact:true}).click();
    await page.getByRole("link",{name:"YAML examples",exact:true}).click();
    await expect(page.locator("pre")).toHaveCount(3);
  });
}

test("phone approval flow keeps the bottom navigation and logs usable",async({page})=>{
  await page.setViewportSize({width:360,height:720});
  await page.goto("http://127.0.0.1:8080/dashboard.html");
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
