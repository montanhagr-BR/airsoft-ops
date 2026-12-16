// Location mode end to end with Leaflet: Controle draws the field, phones share GPS, each team sees only its own.
// Three runs: Esri satellite (with key), grid (no key) and schematic (Leaflet unavailable).
const fs=require('fs'),http=require('http'),path=require('path'),zlib=require('zlib'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve('outputs'),out=path.resolve('work/mapas');fs.mkdirSync(out,{recursive:true});
const baseRuntime=fs.readFileSync(path.join(root,'local-test-runtime.js'),'utf8').replace("if(!storage.getItem('airsoft-player-id-v1'))storage.setItem('airsoft-player-id-v1','P-test-bravo');","");
let mode='satelite';
function pageHtml(file){let html=fs.readFileSync(file,'utf8');
 const runtime=baseRuntime.replace("window.AIRSOFT_MAPS_CONFIG={};",mode==='satelite'?"window.AIRSOFT_MAPS_CONFIG={arcgisKey:'chave-teste',defaultCenter:{lat:-15.6014,lng:-56.0979},defaultZoom:17};":"window.AIRSOFT_MAPS_CONFIG={};");
 html=html.replace(/<script[^>]+src="(?:airsoft-cloud|subscription|supabase|supabase-config|maps-config)\.js[^"]*"[^>]*><\/script>/g,'');
 if(mode==='esquematico')html=html.replace(/<script src="vendor\/leaflet\/leaflet\.js"><\/script>/,'');
 return html.replace(/<head>/i,'<head><script>'+runtime.replace(/<\/script/g,'<\\/script')+'<\/script>');}
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://x').pathname;const f=path.join(root,p);
 if(/^\/(controle|jogador)\.html$/.test(p)){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(pageHtml(f));return;}
 res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'application/octet-stream');
 fs.readFile(f,(e,d)=>e?res.writeHead(404).end():res.end(d));});
// Tiny valid PNG (4x3, solid color) used as the field image.
function png(w,h){const crc=b=>{let c=~0;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c&1?(c>>>1)^0xedb88320:c>>>1;}return ~c>>>0;};
 const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c]);};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
 const rows=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=y*(w*3+1)+1+x*3;rows[o]=60;rows[o+1]=120;rows[o+2]=60;}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);}
const seed={operationName:'Teste de mapa',mode:'Bomba clássica',team1Name:'Equipe Alpha',team2Name:'Equipe Bravo',teamTrackingEnabled:true,locatorUpdateMode:'realtime',running:false,finished:false,
 players:[{id:'P-alpha',name:'Alpha',organization:'Lobos',team:'ct',status:'approved'},{id:'P-bravo',name:'Bravo',organization:'Corvos',team:'terrorist',status:'approved'},{id:'P-charlie',name:'Charlie',organization:'Lobos',team:'ct',status:'approved'}]};

async function run(browser,base,which){
 mode=which;const leaflet=which!=='esquematico';
 const ctx=await browser.newContext({viewport:{width:1280,height:900},geolocation:{latitude:-15.6014,longitude:-56.0979,accuracy:8},permissions:['geolocation']});
 ctx.setDefaultTimeout(8000);
 const tiles=[];await ctx.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base))return r.continue();if(u.includes('arcgis.com'))tiles.push(u);return r.abort();});
 // Counts every marker element ever added, to detect redraw churn.
 await ctx.addInitScript(()=>{window.__added=0;new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)if(n.classList&&n.classList.contains('amMarkerWrap'))window.__added++;}).observe(document,{childList:true,subtree:true});});
 const errors=[];const watch=(p,n)=>p.on('pageerror',e=>errors.push(n+': '+e.message+' @ '+String(e.stack).split('\n').slice(1,5).join(' | ')));
 const closePopup=async page=>page.evaluate(()=>{const b=document.querySelector('#popupClose');if(b&&b.offsetParent)b.click();});
 const ctrl=await ctx.newPage();watch(ctrl,'controle');
 await ctrl.addInitScript(s=>{if(!localStorage.getItem('seeded')){localStorage.setItem('seeded','1');localStorage.setItem('montanha-local-test-v1:airsoft-ops-state-v1',JSON.stringify(s));}},seed);
 await ctrl.goto(base+'/controle.html');await ctrl.waitForTimeout(600);await closePopup(ctrl);
 await ctrl.locator('[data-control-tab="map"]').click();await ctrl.waitForTimeout(400);
 const map=ctrl.locator('#controlTeamMap');
 assert.equal(await map.evaluate(el=>el.classList.contains('leaflet-container')),leaflet,'Leaflet map '+(leaflet?'active':'replaced by schematic'));
 if(which==='satelite'){await ctrl.waitForTimeout(300);assert.ok(tiles.length>0&&tiles.every(u=>u.includes('/World_Imagery/MapServer/tile/')&&u.includes('token=chave-teste')),'Esri imagery tiles requested with the key');}
 if(which==='grade')assert.equal(tiles.length,0,'no tile requests without a key');
 assert.equal(await ctrl.locator('#areaFields').isHidden(),true);assert.equal(await ctrl.locator('#drawActions').isHidden(),true);
 const gap=await ctrl.evaluate(()=>document.getElementById('controlTeamMap').getBoundingClientRect().top-document.getElementById('mapControlSection').getBoundingClientRect().top);
 assert.ok(gap<330,'map close to the top of the section ('+Math.round(gap)+'px)');
 const clickAt=async(fx,fy)=>{await map.scrollIntoViewIfNeeded();const b=await map.boundingBox();await ctrl.mouse.click(b.x+b.width*fx,b.y+b.height*fy);await ctrl.waitForTimeout(120);await closePopup(ctrl);};
 const view=()=>ctrl.evaluate(()=>{const m=window.__airsoftMapInstances&&window.__airsoftMapInstances[0];return m?[m.map.getCenter().lat,m.map.getCenter().lng,m.map.getZoom()]:null;});
 // Field boundary: four corners; the map must not move between clicks.
 await ctrl.selectOption('#mapPlacementTool','boundary');
 const v0=await view();
 for(const [x,y] of [[.15,.2],[.85,.2],[.85,.8],[.15,.8]])await clickAt(x,y);
 assert.deepEqual(await view(),v0,'map stays still while drawing');
 await ctrl.locator('#finishFieldBoundary').click();await ctrl.waitForTimeout(200);
 let st=await ctrl.evaluate(()=>AirsoftBus.read());
 const b=st.fieldBoundary.points;assert.equal(b.length,4);assert.equal(st.fieldBoundary.closed,true);
 const key=leaflet?['lat','lng']:['y','x'],tol=leaflet?5e-5:0.05;
 assert.ok(Math.abs(b[0][key[0]]-b[1][key[0]])<tol&&Math.abs(b[1][key[1]]-b[2][key[1]])<tol,'boundary keeps the clicked rectangle');
 // Area outline visible only to Team 1.
 await ctrl.selectOption('#mapPlacementTool','polygon_area');assert.equal(await ctrl.locator('#areaFields').isVisible(),true);
 await ctrl.fill('#tacticalAreaName','Objetivo Norte');await ctrl.selectOption('#tacticalAreaVisibility','ct');
 for(const [x,y] of [[.4,.3],[.6,.3],[.5,.45]])await clickAt(x,y);
 await ctrl.locator('#finishFieldBoundary').click();await ctrl.waitForTimeout(200);await closePopup(ctrl);
 await ctrl.selectOption('#mapPlacementTool','ct');await clickAt(.3,.7);await clickAt(.25,.7);
 assert.equal((await ctrl.evaluate(()=>AirsoftBus.read().activeDrawingPoints||[])).length,0,'bases do not create a draft line');
 await ctrl.selectOption('#mapPlacementTool','terrorist');await clickAt(.75,.7);
 await ctrl.selectOption('#mapPlacementTool','artifact');await clickAt(.5,.55);
 // Field image (Leaflet only): upload, then two corners.
 if(leaflet){
  await ctrl.selectOption('#mapPlacementTool','field_image');assert.equal(await ctrl.locator('#imageFields').isVisible(),true);
  await ctrl.setInputFiles('#fieldImageFile',{name:'campo.png',mimeType:'image/png',buffer:png(40,30)});
  await ctrl.waitForFunction(()=>AirsoftBus.read().fieldImage&&AirsoftBus.read().fieldImage.url);
  await clickAt(.1,.1);await clickAt(.9,.9);
  const img=await ctrl.evaluate(()=>AirsoftBus.read().fieldImage);
  assert.ok(img.url.startsWith('data:image/jpeg'),'offline image kept on the device');assert.ok(img.bounds[0][0]<img.bounds[1][0]&&img.bounds[0][1]<img.bounds[1][1],'image fitted by two corners');
  assert.equal(await ctrl.locator('#controlTeamMap .leaflet-image-layer').count(),1,'field image drawn');
 }
 await ctrl.selectOption('#mapPlacementTool','none');await ctrl.waitForTimeout(300);
 st=await ctrl.evaluate(()=>AirsoftBus.read());
 assert.equal(st.tacticalAreas.length,1);assert.equal(st.tacticalAreas[0].points.length,3);assert.ok(st.teamStartPositions.ct&&st.teamStartPositions.terrorist&&st.fieldArtifact);
 if(!leaflet){const html=await map.innerHTML();assert.ok(!html.includes('undefined'));assert.equal((html.match(/<polygon/g)||[]).length,2);}
 await map.screenshot({path:`${out}/${which}-controle-planejamento.png`});
 // Phones.
 const pl=await ctx.newPage();watch(pl,'jogador');
 await pl.addInitScript(()=>{localStorage.setItem('montanha-local-test-v1:airsoft-player-id-v1','P-alpha');localStorage.setItem('montanha-local-test-v1:airsoft-player-role-v1','ct');});
 await pl.setViewportSize({width:390,height:844});await pl.goto(base+'/jogador.html');await pl.waitForTimeout(600);
 await ctrl.locator('[data-control-tab="operation"]').click();await ctrl.locator('#start').click();await ctrl.waitForTimeout(500);await closePopup(ctrl);
 await ctrl.evaluate(()=>AirsoftBus.update(s=>{const b=s.players.find(p=>p.id==='P-bravo');b.lat=-15.6008;b.lng=-56.0972;b.lastSeen=Date.now();const c=s.players.find(p=>p.id==='P-charlie');c.lat=-15.6019;c.lng=-56.0985;c.lastSeen=Date.now();}));
 // New GPS fix after the game started (phones report on every move in real-time mode).
 for(let i=0;i<6;i++){await ctx.setGeolocation({latitude:-15.6014,longitude:-56.0979+i*1e-7,accuracy:8});await pl.waitForTimeout(700);
  if(await pl.evaluate(()=>AirsoftBus.read().players.find(p=>p.id==='P-alpha').lat!=null))break;}
 await closePopup(pl);
 const me=await pl.evaluate(()=>AirsoftBus.read().players.find(p=>p.id==='P-alpha'));
 assert.equal(me.lat,-15.6014,'player GPS published');assert.ok(Math.abs(me.lng+56.0979)<1e-5);assert.ok(me.lastFix);
 await pl.locator('[data-tab="squad"]').click();await pl.waitForTimeout(600);
 if(leaflet){
  const titles=await pl.locator('#squadMap .amMarkerWrap').evaluateAll(els=>els.map(e=>e.getAttribute('title')||''));
  assert.ok(titles.some(t=>t.startsWith('Você · Alpha')),'own marker highlighted');assert.ok(titles.some(t=>t.startsWith('Charlie')),'teammate visible');
  assert.ok(!titles.some(t=>t.startsWith('Bravo')),'enemy hidden from CT');assert.ok(!titles.some(t=>t.includes('artefato')),'bomb position hidden from players');
  assert.equal(await pl.locator('#squadMap .leaflet-overlay-pane path').count(),2,'field and team-visible area');
  assert.equal(await pl.locator('#squadMap .leaflet-image-layer').count(),1,'field image shared with players');
  await pl.locator('#squadFit').click();await pl.waitForTimeout(300);
  const p0=await pl.evaluate(()=>__added);await pl.waitForTimeout(3000);assert.equal(await pl.evaluate(()=>__added)-p0,0,'player map not redrawn every second');
  await ctrl.locator('[data-control-tab="map"]').click();await ctrl.waitForTimeout(500);
  const c0=await ctrl.evaluate(()=>__added);await ctrl.waitForTimeout(3000);assert.equal(await ctrl.evaluate(()=>__added)-c0,0,'control map not redrawn every second');
  await ctrl.evaluate(()=>AirsoftBus.update(s=>{s.players.find(p=>p.id==='P-charlie').lat=-15.6021;}));await pl.waitForTimeout(600);
  assert.ok(await pl.evaluate(()=>__added)>p0,'movement redraws the map');
 } else {
  const html=await pl.locator('#squadMap').innerHTML();assert.ok(html.includes('<polygon'));assert.ok(!html.includes('undefined'));
 }
 await pl.screenshot({path:`${out}/${which}-jogador-equipe.png`,fullPage:true});
 await ctrl.locator('[data-control-tab="map"]').click();
 await ctrl.setViewportSize({width:390,height:844});await ctrl.waitForTimeout(400);
 const nameWidth=await ctrl.locator('#tacticalAreaList input[data-area-field="name"]').first().evaluate(el=>el.getBoundingClientRect().width);
 assert.ok(nameWidth>=150,'area name readable on phones ('+Math.round(nameWidth)+'px)');
 await ctrl.locator('#mapControlSection').screenshot({path:`${out}/${which}-controle-celular.png`});
 assert.deepEqual(errors,[]);
 await ctx.close();
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const which of ['satelite','grade','esquematico'])await run(browser,base,which);}
 finally{await browser.close();server.close();}
 console.log('PASS: Leaflet com satélite Esri, sem chave e esquemático — campo, áreas, bases, bomba, imagem do campo, GPS, visão por time, sem redesenho e layout no celular.');
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
