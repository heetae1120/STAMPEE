import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, until } from './helpers/chromium.mjs';
import { start } from './helpers/server.mjs';

// Uses the service routes and their data. The design comparison has separate fixtures.
test('Atlas cover, category map, filters and collection dialogs on the service', async t => {
  const { origin } = await start(t);
  const { open, cdp, evaluate, click, waitFor, widthFits, exceptions, errors } = await chromium(t, null, { origin });
  const sizes = [[320, 720], [375, 812], [390, 844], [430, 920], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
  const categories = ['food', 'living', 'beauty', 'home', 'fashion', 'tech'];
  const size = async (width, height) => {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 760 });
    await evaluate('document.fonts.ready.then(()=>true)');
    await evaluate('new Promise(r => requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
  };
  const checkMap = async (page) => {
    for (const [width, height] of sizes) {
      await size(width, height);
      assert(await widthFits(), page + ' @ ' + width);
      assert(await evaluate(`(()=>{
        const logo=document.querySelector('.front-logo svg');
        if (logo) {
          const box=logo.getBoundingClientRect();
          const menu=document.querySelector('.front-bar nav').getBoundingClientRect();
          const actions=document.querySelector('.front-bar button').getBoundingClientRect();
          const expected=innerWidth<360?112:innerWidth<=760?Math.min(156,innerWidth*.36):innerWidth<=1100?156:184;
          return Math.abs(box.width-expected)<1 && box.right<=actions.left &&
            (innerWidth<=820 ? box.bottom<=menu.top : box.right<=menu.left && menu.right<=actions.left);
        }
        const brand=document.querySelector('.site-header .brand');
        const next=document.querySelector('.site-header .nav').offsetWidth
          ? document.querySelector('.site-header .nav') : document.querySelector('.header-right');
        return brand.querySelector('b').textContent==='STAMPEE' &&
          brand.getBoundingClientRect().right<=next.getBoundingClientRect().left;
      })()`), 'wordmark @ '+width);
      const map = await evaluate(`(()=>{
        const rect = document.querySelector('.atlas-trail, .atlas-open').getBoundingClientRect();
        const labels = Array.from(document.querySelectorAll('.atlas-label'), el=>el.getBoundingClientRect());
        const strip = document.querySelector('.atlas-trail');
        const right = strip ? rect.left + strip.scrollWidth : rect.right;
        const heading = document.querySelector('#hero-title h1');
        return {
          count:labels.length,
          outside:labels.some(b => b.x<rect.x || b.right>right+1 || b.y<rect.y || b.bottom>rect.bottom),
          overlap:labels.some((a,i)=>labels.slice(i+1).some(b=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)),
          wraps:!!heading && heading.offsetHeight > parseFloat(getComputedStyle(heading).lineHeight)*2.1
        };
      })()`);
      assert.deepEqual(map, {count:6, outside:false, overlap:false, wraps:false}, page+' @ '+width);
    }
  };
  await cdp('Emulation.setEmulatedMedia', { features:[{name:'prefers-reduced-motion', value:'reduce'}] });
  await open('/');
  await waitFor('.atlas-cover .atlas-stop');
  await waitFor('.front-logo svg');
  assert.equal(await evaluate('document.querySelectorAll("main h1").length'), 1);
  assert.equal(await evaluate('document.querySelector(".front-banner h1").textContent'), '오늘의 체험단');
  assert.equal(await evaluate('document.querySelectorAll(".atlas-map").length'), 1);
  assert(await evaluate('!!document.querySelector(".front-banner:has(.atlas-strip) + .front-tabs")'));
  await size(390,844);
  for (let i=1; i<=6; i++) {
    await click('.atlas-next');
    await until(()=>evaluate(`(()=>{
      const row=document.querySelector('.atlas-trail');
      return Math.abs(row.scrollLeft - row.getBoundingClientRect().width * ${i%6}) < 1;
    })()`),'next island '+i);
  }
  await checkMap('cover');
  assert.equal(await evaluate('document.querySelectorAll(".atlas-cover .island").length'), 6);
  assert(await evaluate('document.fonts.check(\'40px "Gasoek One"\', "취향을 따라")'));
  assert.match(await evaluate('document.querySelector(".atlas-food").href'), /category=restaurant,cafe,food$/);
  await click('.atlas-guide');
  await waitFor('.hero-pop a[href$="/my/stickerbook"]');
  await click('.hero-pop .modal-close');
  await click('.atlas-tools button:last-child');
  await waitFor('.hero-pop a[href$="/rewards"]');
  await click('.hero-pop .modal-close');
  await click('.atlas-link');
  await waitFor('.atlas-open');
  await checkMap('full map');
  assert.equal(await evaluate('document.querySelectorAll(".atlas-open .island").length'), 6);
  // 1440 × 900 physical pixels at 200% effective size. Also exercise actual pinch zoom.
  await cdp('Emulation.setDeviceMetricsOverride',{width:720,height:450,deviceScaleFactor:2,mobile:false});
  await until(widthFits,'atlas 2x reflow');
  const tree=await cdp('Accessibility.getFullAXTree');
  const names=await evaluate("[...document.querySelectorAll('.atlas-open .atlas-stop')].map(x=>x.ariaLabel)");
  assert.equal(names.length,6);
  for(const name of names)assert(name&&tree.nodes.some(n=>n.role.value==='button'&&n.name?.value===name));
  await size(390, 844);
  await cdp('Emulation.setPageScaleFactor',{pageScaleFactor:2});
  await until(()=>evaluate('visualViewport.scale>1.9'),'pinch zoom');
  assert(await widthFits());
  await cdp('Emulation.setPageScaleFactor',{pageScaleFactor:1});
  for (const [i, key] of categories.entries()) {
    await click('.atlas-'+key);
    await waitFor('.atlas-directory li:nth-child('+(i+1)+') [aria-pressed=true]');
    await waitFor('.atlas-details h2');
    const query=['restaurant,cafe,food','living','beauty','home','fashion','electronics'][i];
    assert.equal(await evaluate("new URL(document.querySelector('.atlas-details a.btn-block').href).searchParams.get('category')"),query);
    assert.equal(await evaluate('document.querySelector(".atlas-details h2").textContent'),
      await evaluate('document.querySelector(".atlas-stop[aria-pressed=true]").ariaLabel.split(" · ")[0]'));
  }
  await click('.atlas-directory li:first-child button');
  await waitFor('.atlas-food[aria-pressed=true]');
  await click('.atlas-details a.btn-block');
  await waitFor('.p2-chips');
  assert.match(await evaluate('location.search'), /category=restaurant,cafe,food/);
  assert.match(await evaluate('document.querySelector(".p2-chips").innerText'), /맛있는 마을/);
  await until(widthFits, 'filtered list fits');
  assert.deepEqual(exceptions, []);
  assert.deepEqual(errors, []);
});


test('a cancelled route module offers a manual recovery without submitting anything',async t=>{
  const {origin}=await start(t);
  const {open,cdp,waitFor,click,exceptions}=await chromium(t,null,{origin});
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs',{urls:['*Home-*.js']});
  await open('/');
  await waitFor('#root section[role=alert] button');
  await cdp('Network.setBlockedURLs',{urls:[]});
  await click('#root section[role=alert] button');
  await waitFor('.front-banner .atlas-strip');
  assert.deepEqual(exceptions,[]);
});
