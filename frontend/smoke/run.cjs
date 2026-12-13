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
    const page=await browser.newPage();
    page.setDefaultTimeout(15000);
    page.on('console', msg=>{if(msg.type()==='error') console.log(msg.text().slice(0,100))});
    page.on('pageerror', e=>console.log('PAGE ERROR',e.message.slice(0,160)));
    let signed=false, accepted=false, cancelled=false;
    const token='z'.repeat(43);
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(signed && url.hostname!=='local.test'){
        const headers={'Access-Control-Allow-Origin':'https://local.test','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS'};
        const method=route.request().method();
        if(method==='OPTIONS')return route.fulfill({status:204,headers});
        let json=[];
        if(url.pathname.endsWith('/me'))json={id:2,name:'Test',email:'test@example.com'};
        if(url.pathname.endsWith('/lists/'))json=[{id:7,name:'Dinner',owner_id:2}];
        if(url.pathname.endsWith('/invite')){
          if(method==='DELETE')cancelled=true;
          json={token,expires_at:new Date(Date.now()+300000).toISOString()};
        }
        if(url.pathname.endsWith('/invites/accept')){
          accepted=route.request().postDataJSON().token===token;
          json={list_id:7};
        }
        return route.fulfill({headers,json});
      }
      if(url.hostname!=='local.test')return route.fulfill({status:401,json:{detail:'Not authenticated'}});
      if(url.pathname.includes('/ocr/'))console.log('OCR asset',url.pathname);
      const path='build'+url.pathname;
      const file=fs.existsSync(path)&&fs.statSync(path).isFile()?path:'build/index.html';
      return route.fulfill({path:file,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.gz')?'application/octet-stream':undefined});
    });
    const click=async name=>{try{await page.getByText(name,{exact:true}).click({timeout:6500})}catch(e){console.log('UI:',(await page.locator('body').innerText()).slice(0,450));throw e}};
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
    await click('Paste list');await click('Printed photo import (experimental)');
    await page.locator('input[type=file]').setInputFiles({name:'printed.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.getByText(/Check the text below|Could not read that photo/).waitFor({timeout:35000});
    assert.match(await page.getByLabel('Grocery text').inputValue(),/Milk[\s\S]*Bread/i);
    await fits();
    console.log('Desktop photo recognition and width passed');
    await click('Exit guest list');
    await page.getByText('Open guest list',{exact:true}).waitFor();
    signed=true;
    await page.goto('https://local.test/lists');
    await page.getByLabel('Share Dinner',{exact:true}).first().click();
    await click('Create 5-minute QR');
    const img=page.getByAltText('One-time list invitation');
    await img.waitFor();
    await page.addScriptTag({path:require.resolve('jsqr')});
    const link=await img.evaluate(async el=>{
      await el.decode();
      const c=document.createElement('canvas');c.width=c.height=320;
      const ctx=c.getContext('2d');ctx.drawImage(el,0,0);
      return window.jsQR(ctx.getImageData(0,0,320,320).data,320,320)?.data;
    });
    assert.equal(link,'https://local.test/login#join='+token);
    await page.setViewportSize({width:375,height:812});await fits();
    await click('Cancel code');
    await page.getByText(/Unused code cancelled/).waitFor();
    assert(cancelled);
    await page.goto(link);
    await page.getByText('Join as viewer').waitFor();
    assert(!page.url().includes(token));assert(!accepted);
    await click('Join as viewer');
    await page.waitForURL('**/lists/7');
    assert(accepted);
    console.log('QR decode, mobile layout, cancellation, URL cleanup and explicit acceptance passed with simulated API');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});