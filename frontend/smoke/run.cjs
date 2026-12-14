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
        if(method==='POST' && url.pathname.endsWith('/7/items'))return route.fulfill({headers,json:{id:15,purchased:false,...route.request().postDataJSON()}});
if(url.pathname.endsWith('/7/items'))json=[{id:8,name:'Carrots',quantity:1,purchased:false},{id:9,name:'Sirloin steak',category:'beverages.tea',quantity:2,purchased:false},{id:10,name:'Whole milk',quantity:1,purchased:true}];
if(url.pathname.endsWith('/everyday'))json={staples:[{id:7,name:'Eggs',quantity:1}],recent:[],use_first:[],restocked_list_ids:[]};
if(url.pathname.endsWith('/recipes/search'))json=[{external_id:"42",title:"Chicken and rice",category:"Dinner",area:"Italian"}];
if(url.pathname.endsWith('/templates'))json=[{slug:"weekend",name:"Weekend groceries",item_count:8,category:"meal",description:"Everything for a weekend breakfast."}];
if(url.pathname.endsWith('/templates/categories'))json=["meal","household","diet","party"];
if(url.pathname.endsWith('/kroger/status'))json={configured:true};

        if(method==='PATCH'){
          if(fail){fail=false;return route.fulfill({status:400,headers,json:{detail:'test'}})}
          json={id:8,purchased:true};
        }
        if(url.pathname.endsWith('/me'))json={id:2,name:'Test',email:'test@example.com'};
        if(url.pathname.endsWith('/lists/'))json=[{id:7,name:'Dinner',owner_id:2},{id:5,name:'Weekly groceries',owner_id:2},{id:13,name:'Household',owner_id:3,role:'viewer',shared:true}];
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
const shot=async tag=>{const data=(await page.screenshot({type:'jpeg',quality:38,animations:'disabled'})).toString('base64');data.match(/.{1,1700}/g).forEach((s,i)=>console.log('SHOT'+tag+'_'+i+'_'+s))};
signed=true;
const clickButton=name=>page.getByRole("button",{name,exact:true}).click();
const visit=async route=>page.goto('https://local.test/'+route);
await visit('lists');
await page.locator('.workspace-list-title').waitFor();
await page.locator('.lm-item__name').first().waitFor();

for(const width of [320,375,768,901,1024,1366]){
  await page.setViewportSize({width,height:812});await fits();
}

await page.setViewportSize({width:375,height:812});
await click('Switch or create a list');await fits();await click('Switch or create a list');
await click('Quantity & details');await fits();
await page.getByLabel('Item quantity').fill("3");await page.getByLabel("Note",{exact:true}).fill("ripe");
const entry=page.getByLabel("Item name",{exact:true});
await entry.fill('Bananas');await entry.press("Enter");await page.getByText('Bananas',{exact:true}).waitFor();
await page.getByText("ripe",{exact:true}).waitFor();assert.equal(await entry.inputValue(),"");await fits();
await page.getByLabel("Edit Carrots").click();await fits();await clickButton('Cancel');
await click('Share');await page.getByRole("dialog").waitFor();await fits();await page.keyboard.press('Escape');
await click('Switch or create a list');await click('Household');await page.locator('.trip-heading').getByText(/View only/).waitFor();assert.equal(await page.getByLabel("Item name").count(),0);
await click('Switch or create a list');await click('Dinner');await page.getByLabel('Item name',{exact:true}).waitFor();
await click('Sort & filter');
await page.getByLabel('Search items').fill('unmatched');
await click('Clear filters');await fits();
await page.getByLabel('List options',{exact:true}).click();
await click('Reuse list');await fits();await click('Create copy');await page.getByText(/0 items confirmed/).waitFor();await click('Close');
await visit('lists/7');
await page.locator('.lm-item__name').first().waitFor();
await click('Shop mode');
await click('Carrots');
await page.getByText('Carrots',{exact:true}).waitFor();
await click('Carrots');
await page.getByText('Carrots',{exact:true}).waitFor({state:"hidden"});
await click('Back to full list');
await fits();
for (const route of ['account','everyday','recipes','templates','stores','help']){
 await visit(route);await page.locator('main h1, main .lm-empty__title, main .alert').first().waitFor();
 if(route==='help'){await page.getByLabel('Search help').fill('password');await click('How do I change my password?')}
 if(route==='recipes'&&await page.getByLabel("Search recipes").count()){await page.getByLabel("Search recipes").fill('Chicken');await page.getByText('Chicken and rice').waitFor();}
 if(route==='templates'){await page.setViewportSize({width:375,height:812});await page.waitForTimeout(300);await shot("templates");}
 if(route==='account'){await click('Security');await page.setViewportSize({width:375,height:812});await shot("account")}
 if(route==='everyday'){await click('Buy again');await click('Use soon');await click('My regulars');await page.setViewportSize({width:375,height:812});}
 for (const width of [320,375,768,1366]){
  await page.setViewportSize({width,height:812});await fits();
 }
 console.log('Checked',route);
}
console.log('Shopping checks passed');
} finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});