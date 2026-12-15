const chromium = require('@sparticuz/chromium');
const {chromium:launcher} = require('playwright-core');
const fs = require('fs');
const assert = require('node:assert');
(async()=>{
  const path=require("path");
  const bin=path.join(path.dirname(require.resolve('@sparticuz/chromium')),'../bin/al2023.tar.br');
  const libs=fs.mkdtempSync('/tmp/browser-libs-');
  const tar=require('node:zlib').brotliDecompressSync(fs.readFileSync(bin));
  require('child_process').execFileSync('tar',['-xf','-','-C',libs],{input:tar});
  const folder=path.dirname(fs.readdirSync(libs,{recursive:true}).find(name=>name.endsWith('libnss3.so')));
  process.env.LD_LIBRARY_PATH=path.join(libs,folder)+':'+(process.env.LD_LIBRARY_PATH||'');
  const browser=await launcher.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:true});
  try {
    const page=await browser.newPage({deviceScaleFactor:0.55});
    page.setDefaultTimeout(15000);
    page.on('console', msg=>{ console.log(msg.text().slice(0,100))});
    page.on('pageerror', e=>console.log('PAGE ERROR',e.message.slice(0,160)));

    let sprites = 0;
    const external=[];
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=="local.test"){external.push(url.hostname);return route.abort()}
      if(url.pathname==="/groceries.svg") sprites++;
      const file="build"+url.pathname;
      return route.fulfill({path:fs.existsSync(file)&&fs.statSync(file).isFile()?file:"build/index.html"});
    });
    const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow '+page.url()+JSON.stringify(page.viewportSize()));
    await page.goto("https://local.test/welcome");
    await page.getByText('Open guest list',{exact:true}).waitFor();
    for(const width of [320,375,768,1024,1366]){await page.setViewportSize({width,height:812});await fits();}
    await page.getByText('Explore sample lists').click();
    await page.getByText("Sirloin steak",{exact:true}).waitFor();
    for(const width of [1366,1024,768,320,375]){await page.setViewportSize({width,height:812});await fits();}
    await page.getByText("Sirloin steak",{exact:true}).scrollIntoViewIfNeeded();
    assert(await page.locator('.tiles .lm-item__main').first().evaluate(el=>getComputedStyle(el).flexDirection==='column'));
    
    await page.getByLabel("Show rows",{exact:true}).click();
    await page.getByLabel("Show cards",{exact:true}).click();
    const input=page.getByLabel("Item name",{exact:true});
    const noodles=page.locator(".lm-item").filter({hasText:"Rice Noodles"});
    const art=noodles.locator("use");
    await art.waitFor({timeout:5000});
    assert.equal(await art.getAttribute("href"),"/groceries.svg#steaming-bowl");
    assert.equal(sprites,1);
    assert(await art.evaluate(el=>el.getBBox().width>0));
    assert(await page.locator(".lm-nav__links use").first().evaluate(el=>el.getBBox().width>0));
    await noodles.getByLabel("Edit Rice Noodles").click();
    await fits();
    await page.getByLabel("Grocery icon",{exact:true}).selectOption("spaghetti");
    await page.getByLabel("Save Rice Noodles").click();
    await page.reload();
    await art.waitFor({timeout:5000});
    assert.equal(await art.getAttribute("href"),"/groceries.svg#spaghetti");
    await input.fill("2 x 500g Spaghetti");await input.press("Enter");
    await page.getByText("Rice Noodles",{exact:true}).waitFor({timeout:5000});
    await page.getByText("500 g",{exact:true}).waitFor({timeout:5000});
    for(const width of [320,375,768,1366]){
      await page.setViewportSize({width,height:812});
      for(const view of ["Show cards","Show rows"]){
        await page.getByLabel(view,{exact:true}).click();
        await fits();
      }
    }
    await page.reload();
    await page.locator('[aria-label="Show rows"][aria-pressed=true]').waitFor({timeout:5000});
    await input.fill("Test grocery");await input.press("Enter");
    await page.getByText("Test grocery",{exact:true}).waitFor();
    await page.reload();await page.getByText("Test grocery",{exact:true}).waitFor();
    await page.getByText("Shop mode",{exact:true}).click();
    await page.getByLabel("Item name",{exact:true}).fill("Forgotten lemons");
    await page.getByLabel("Item name",{exact:true}).press("Enter");
    await page.getByText("Forgotten lemons",{exact:true}).waitFor();
    const card=page.locator(".lm-shop-card").filter({hasText:"Sirloin steak"});
    await card.waitFor();
    assert.equal(await page.locator(".lm-shop-card .bi-123").count(),0);
    assert.match(await card.innerText(),/Qty \d+/);
    for(const width of [320,375,1366]){await page.setViewportSize({width,height:812});await fits();}
    await page.getByText("Budget & receipts",{exact:false}).first().click();
    await page.getByLabel(/Monthly budget/).fill("95");
    await page.getByText("Save budget").click();
    await page.getByLabel(/Receipt total/).fill("11.55");
    await page.getByText("Log receipt").click();
    await page.getByText("$83.45 left this month").waitFor();
    await page.setViewportSize({width:320,height:812});await fits();
    await page.context().setOffline(true);
    await card.click();
    await page.getByText(/1 pending/).waitFor({timeout:5000});
    await page.context().setOffline(false);
    await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith("trip-check:")));
    await page.reload();
    await page.getByText("$83.45 left this month").waitFor();
    await page.getByLabel("Item name",{exact:true}).fill("Test grocery");
    await page.getByLabel("Item name",{exact:true}).press("Enter");
    await page.getByRole("button",{name:"Add anyway"}).waitFor();
    await page.goto("https://local.test/everyday");await page.getByText("My regulars",{exact:true}).waitFor();
    assert(!external.some(host=>host.includes("tobuylists")));
    console.log("Sample preview checks passed");
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
