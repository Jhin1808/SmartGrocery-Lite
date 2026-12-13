const chromium = require('@sparticuz/chromium');
const {chromium:launcher} = require('playwright-core');
const fs = require('fs');
const assert = require('node:assert');
(async()=>{
  const browser=await launcher.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:true});
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e=>console.log('PAGE ERROR',e.message.slice(0,160)));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='local.test')return route.abort();
      const path='build'+url.pathname;
      const file=fs.existsSync(path)&&fs.statSync(path).isFile()?path:'build/index.html';
      return route.fulfill({path:file,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.gz')?'application/octet-stream':undefined});
    });
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow');
    await page.setViewportSize({width:375,height:812});
    await page.goto('https://local.test/login');
    await click('Open guest list');
    await click('Paste list');
    await page.getByLabel('Grocery text').fill('3 Apples\nFrozen pizza');
    await click('Review items');
    await fits();
    await click('Add 2 items');
    await page.getByRole('heading',{name:'Produce'}).waitFor();
    await page.getByRole('checkbox',{name:/Apples/}).check();
    await fits();
    await page.reload();
    await page.getByRole('checkbox',{name:/Apples/}).waitFor();
    assert(await page.getByRole('checkbox',{name:/Apples/}).isChecked());
    console.log('Mobile guest import, width and reload passed');
    await page.setViewportSize({width:1366,height:800});
    const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=680;canvas.height=240;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,680,240);ctx.fillStyle='black';ctx.font='56px sans-serif';ctx.fillText('Milk',35,88);ctx.fillText('Bread',35,176);return canvas.toDataURL().split(',')[1]});
    await page.locator('input[type=file]').setInputFiles({name:'printed.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.getByText(/Check the text below/).waitFor({timeout:35000});
    assert.match(await page.getByLabel('Grocery text').inputValue(),/Milk[\s\S]*Bread/i);
    await fits();
    console.log('Desktop photo recognition and width passed');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});