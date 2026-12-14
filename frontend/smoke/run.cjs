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
    let fail=true, signed=false, accepted=false, cancelled=false;
    const token='z'.repeat(43);
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(signed && url.hostname!=='local.test'){
        const headers={'Access-Control-Allow-Origin':'https://local.test','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS'};
        const method=route.request().method();
        if(method==='OPTIONS')return route.fulfill({status:204,headers});
        let json=[];
if(method==='POST' && url.pathname.endsWith('/lists/'))return route.fulfill({headers,json:{id:23}});
if(method==='POST' && url.pathname.endsWith('/23/items'))return route.fulfill({headers,status:400,json:{detail:'test'}});
        if(url.pathname.endsWith('/7/items'))json=[{id:8,name:'Carrots',quantity:1,purchased:false}];
        if(method==='PATCH'){
          if(fail){fail=false;return route.fulfill({status:400,headers,json:{detail:'test'}})}
          json={id:8,purchased:true};
        }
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
      if(/png|ico/.test(path))console.log(path,fs.existsSync(path));const file=fs.existsSync(path)&&fs.statSync(path).isFile()?path:'build/index.html';
      return route.fulfill({path:file,contentType:file.endsWith('.png')?'image/png':file.endsWith('.ico')?'image/x-icon':file.endsWith('.js')?'application/javascript':file.endsWith('.gz')?'application/octet-stream':undefined});
    });
    const click=async name=>{try{await page.getByText(name,{exact:true}).click({timeout:6500})}catch(e){console.log('UI:',(await page.locator('body').innerText()).slice(0,450));throw e}};
    const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow');
    await page.setViewportSize({width:375,height:812});
    await page.goto('https://local.test/login');


await page.getByText('Open guest list',{exact:true}).waitFor();
await page.locator('.market-art').evaluate(el=>el.decode());
const shot=async tag=>{const data=(await page.screenshot({type:'jpeg',quality:38,animations:'disabled'})).toString('base64');data.match(/.{1,1700}/g).forEach((s,i)=>console.log('SHOT'+tag+'_'+i+'_'+s))};
for(const width of [320,375,768,1024,1440,375]){
 await page.setViewportSize({width,height:812});await fits();if(width===1024)await shot("desktop");
}
const ink=()=>page.locator('.market-guest em').evaluate(el=>getComputedStyle(el,'::after').animationName);
assert.equal(await ink(),'market-ink');
await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await ink(),'none');
await click('Create account'); await page.locator('#reg-email').waitFor();await fits();
await page.locator('.lm-tab').first().click();await page.locator('#login-email').waitFor();
await page.emulateMedia({reducedMotion:'no-preference'});
await click('Open guest list');
const input=page.locator('#demo-item-name');
await input.fill('Kale');
await input.press('Enter');
await page.getByText('Kale',{exact:true}).click();
assert.equal(await page.locator('.trip-meter progress').evaluate(el=>el.value),1);
await shot('guest');await click('Hide bought');
assert.equal(await page.getByText('Kale',{exact:true}).count(),0);
await fits();
await click('Reuse list');await fits();await click('Create copy');
await page.getByText('Kale',{exact:true}).waitFor();
assert(!await page.getByRole('checkbox').first().isChecked());
await page.locator('#demo-list-picker').selectOption('1');
await page.getByText('Kale',{exact:true}).click();
await click('Exit guest list');
await page.getByText('Open guest list',{exact:true}).waitFor();
signed=true;
await page.goto('https://local.test/lists');
await page.getByText('Shopping lists',{exact:true}).first().waitFor();await fits();
await page.setViewportSize({width:1366,height:800});await fits();
await page.setViewportSize({width:375,height:812});
await shot('lists');await page.goto('https://local.test/account');await page.locator('.profile-grid').waitFor();await fits();await page.goto('https://local.test/reset');await page.locator('.recovery-page').waitFor();await fits();await page.goto('https://local.test/lists/7');
await click('Reuse list');await fits();await click('Create copy');await page.getByText(/0 items confirmed/).waitFor();await click('Close');await click('Shop');
await page.getByLabel('Search items').fill('unmatched');
await click('Clear filters');
await fits();
await click('Carrots');
await page.getByText(/Couldn’t save the change/).waitFor();
await click('Carrots');
await click('Back to full list');
await page.setViewportSize({width:1366,height:800});await fits();
console.log('Shopping checks passed');
} finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});