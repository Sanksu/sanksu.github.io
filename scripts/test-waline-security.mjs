import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
try {
  const page = await browser.newPage({locale:'en-US'});
  const root = path.resolve('dist');
  const errors = [];
  const contentTypes = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.xml':'application/xml'};
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if(url.hostname === 'test.local'){
      const pathname=decodeURIComponent(url.pathname);
      const file=path.resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
      if(!file.startsWith(root+path.sep))return route.fulfill({status:403});
      try {return await route.fulfill({body:await fs.readFile(file),contentType:contentTypes[path.extname(file)]||'application/octet-stream'});}
      catch {return route.fulfill({status:404});}
    }
    if(url.hostname==='waline.sanksu.cn') {
      let data=[];
      if(url.pathname.endsWith('/comment') && !url.searchParams.has('type'))data={page:1,totalPages:0,data:[],count:0};
      return route.fulfill({json:{errno:0,data},headers:{'Access-Control-Allow-Origin':'*'}});
    }
    return route.abort();
  });
  for(const p of ['/','/about/','/archive/','/categories/','/tags/','/search/','/posts/2026/06/30/latex%E8%8D%89%E7%A8%BF%E6%B5%8B%E8%AF%95/']) {
    const response=await page.goto('http://test.local'+p);
    assert.equal(response.status(),200,p);
    assert.ok(await page.title(),p);
    console.log('PASS',p,await page.title());
  }
  await page.locator('.wl-editor').waitFor({timeout:15000});
  const editor=page.locator('.wl-editor');
  await editor.fill('**Safe Markdown** <img src="data:image/png;base64,AA==" onerror="void(0)">');

  const preview=page.locator('[title="Preview"],[aria-label="Preview"],[title="预览"],[aria-label="预览"]').first();
  if(await preview.count()) await preview.click();
  await page.locator('.wl-preview strong').waitFor({state:'attached',timeout:8000});
  assert.equal(await page.locator('.wl-preview strong').textContent(),'Safe Markdown');
  assert.equal(await page.locator('.wl-preview [onerror]').count(),0);
  assert.equal(await page.locator('.wl-preview img').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS Waline live Markdown preview strips event attribute; normal formatting preserved');
} finally {await browser.close();}
