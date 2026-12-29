import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {verify} from '../cli.mjs'
import {nist,tied,broken,fans} from '../examples.mjs'

const root=resolve(process.env.STATIC_ROOT||'.')
const files={'index.html':'text/html','style.css':'text/css','app.mjs':'text/javascript',
  'examples.mjs':'text/javascript','engine.mjs':'text/javascript','LICENSE':'text/plain'}
const dir=resolve(process.env.CAPTURE||'dist/shots')
mkdirSync(dir,{recursive:true})
const disk=f=>readFileSync(resolve(root,f))
let server,url=process.argv[2]
if(!url) {
  server=createServer((req,res)=>{
    const file=req.url.slice('/riskstair/'.length)||'index.html'
    if(!req.url.startsWith('/riskstair/') || !Object.hasOwn(files,file))
      return res.writeHead(404).end()
    res.writeHead(200,{'content-type':files[file]+';charset=utf-8'})
    res.end(disk(file))
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  url='http://127.0.0.1:'+server.address().port+'/riskstair/'
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
console.log('Chromium',browser.version(),process.argv[2]||'local /riskstair/')
try {
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:width===1280?960:850},
    isMobile:width<500,hasTouch:width<500,acceptDownloads:true})
  page.setDefaultTimeout(8000)
  const errors=[],seen=new Set(),checks=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())) errors.push(m.text())})
  page.on('requestfailed',r=>{if(!r.url().endsWith('/LICENSE')) errors.push(r.url())})
  page.on('response',r=>{
    if(!r.url().startsWith(url)||!r.ok()) errors.push([r.url(),r.status()])
    const f=r.url().slice(url.length)||'index.html'
    seen.add(f)
    if(f!=='LICENSE') checks.push(r.body().then(b=>b.equals(disk(f))).catch(()=>false))
  })
  const el=s=>page.locator('#'+s)
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))
  async function download(button){
    const next=page.waitForEvent('download')
    await button.click()
    return await next
  }
  async function scan(){
    const v=await page.evaluate(async()=>(await window.axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,4)]))
    assert.deepEqual(v,[])
    await fit()
  }
  await page.goto(url)
  assert.deepEqual(errors,[])
  const read=id=>el(id).textContent()
  assert.equal(await read('count'),'4')
  assert.ok((await Promise.all(checks)).every(Boolean))
  await page.reload()
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core')})
  async function save(label,input){
    const path=dir+'/'+width+'-'+label+'.json'
    await (await download(el('download'))).saveAs(path)
    const data=JSON.parse(readFileSync(path))
    assert.deepEqual(data.input,input)
    assert.ok(verify(data))
    return data
  }
  assert.equal(await read('low'),'4277247/26180')
  assert.equal(await read('high'),'306057/1870')
  assert.equal(await el('lookup').inputValue(),'4')
  assert.equal(await page.locator('#witness tbody tr').count(),6)
  await page.screenshot({path:dir+'/'+width+'-demo.png',fullPage:true})
  await scan()
  await save('demo',nist)
  await el('zoom').press('Enter')
  assert.equal(await el('zoom').getAttribute('aria-pressed'),'true')
  await el('step').press('ArrowLeft')
  assert.equal(await read('selected'),'98 h')
  await el('lookup').selectOption('2')
  await el('risk').selectOption('17')
  assert.match(await read('prediction'),/3 of 4/)
  await el('lookup').selectOption('4')
  await el('risk').selectOption('15')
  await el('apply').press('Enter')
  assert.equal(await read('count'),'2')
  await el('undo').click()
  assert.equal(await read('count'),'4')
  await el('lang').click()
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-Hans')
  await page.screenshot({path:dir+'/'+width+'-zh.png',fullPage:true})
  await scan()
  await el('reveal').click()
  assert.equal(await read('count'),'1')
  assert.equal(await read('high'),'4277247/26180')
  await el('reset').click()
  assert.equal(await read('count'),'4')
  await el('example').selectOption('fans')
  assert.equal(await read('count'),'308')
  assert.equal(await el('lookup').inputValue(),'2')
  await page.locator('#distribution summary').press('Enter')
  await page.locator("#risks li").first().waitFor()
  assert.match(await read('risks'),/94 条/)
  await scan()
  await page.screenshot({path:dir+'/'+width+'-fans.png',fullPage:true})
  await save('fans',fans)
  await el('risk').selectOption('65')
  await el('apply').click()
  assert.equal(await read('count'),'94')
  await el('reveal').click()
  assert.equal(await read('count'),'1')
  assert.equal(await read('low'),'352611555797/37081590')
  await el('example').selectOption('tied')
  await save('ties',tied)
  await el('example').selectOption('broken')
  assert.equal(await read('count'),'0')
  assert.match(await read('conflict'),/56/)
  assert.ok(await el('records').isHidden())
  await scan()
  await save('broken',broken)
  await page.locator('#editor summary').press('Enter')
  await el('json').fill('{"units":1}')
  await el('run').click()
  assert.ok(await el('download').isDisabled())
  assert.match(await read('error'),/INVALID/)
  await scan()
  await el('discard').click()
  const input={units:8,horizon:1000000,rows:[{time:1,risk:null,fail:1,percent:'87.500'}]}
  await el('json').fill(JSON.stringify(input))
  await el('run').press('Enter')
  assert.equal(await read('count'),'1')
  await scan()
  assert.ok(await page.locator('#chart text').evaluateAll(labels=>labels.every(label=>{
    const b=label.getBBox()
    return b.x>=0 && b.x+b.width<=label.ownerSVGElement.clientWidth
  })))
  await save('custom',input)
  const license=page.locator('footer a')
  assert.equal(await license.getAttribute('href'),'./LICENSE')
  const bytes=await license.evaluate(async link=>{
    const response=await fetch(link.href)
    if(!response.ok) throw Error('License HTTP '+response.status)
    return Array.from(new Uint8Array(await response.arrayBuffer()))
  })
  assert.deepEqual(Buffer.from(bytes),disk('LICENSE'))
  assert.deepEqual(errors,[])
  assert.ok((await Promise.all(checks)).every(Boolean))
  for(const f of Object.keys(files)) if(f!=='LICENSE') assert.ok(seen.has(f))
  console.log(width,'reload, EN/ZH, six axe scans, keyboard, lookup, undo, reveal, chart, conflict, custom input, error recovery, fans, 5 downloads, assets, clean console')
  await page.close()
 }
} finally {
 await browser.close()
 server?.close()
}
