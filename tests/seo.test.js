const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const sharp = require('sharp');
const pages = require('../pages');
const server = require('../server');
const url = path => new URL(path,pages.publicOrigin);

test('Public pages provide previews and parseable structured data', () => {
  const data = structuredClone(pages.defaults);
  const photo = {image:'/media/' + 'a'.repeat(32) + '.jpg',alt:''};
  data.projects = [{title:'Court',photos:[photo,photo]}];
  data.blogPosts = [{slug:'test',published:true,title:'Test',summary:'</script><b>',body:'Sample',...photo}];
  for (const path of ['/', '/blog/test', '/contact', '/services/' + data.services[0].slug]) {
    const {html} = pages.render(url(path),data);
    for (const tag of ['title','type','image','url']) assert.ok(html.includes('property="og:' + tag + '" content="'));
    if (!process.env.GA_MEASUREMENT_ID) {
      assert.equal(html.split('gtm.js?id=GTM-WSV3ZD3S').length,2);
      assert.ok(html.includes('ns.html?id=GTM-WSV3ZD3S'));
    }
    const schema = JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(schema['@graph'][2].url,url(path).href);
    assert.doesNotMatch(html, /<img[^>]+alt=""|info@likithasports\.in/);
    if (path === '/') {
      assert.match(html,/data-full="\/images\/1600\/media\//);
      assert.match(html,/srcset="\/images\/300\/media\//);
    }
  }
  const missing = pages.render(url('/missing'),data);
  assert.equal(missing.status,404);
  assert.match(missing.html,/href="\/"/);
});

test('WebP derivatives preserve proportions and restrict input paths and sizes', async t => {
  const app = http.createServer(server);
  await new Promise(resolve => app.listen(0,'127.0.0.1',resolve));
  t.after(() => app.close());
  const get = path => fetch('http://127.0.0.1:' + app.address().port + path);
  const response = await get('/images/240/logo.png.webp');
  assert.equal(response.headers.get('content-type'),'image/webp');
  const image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  assert.deepEqual([image.width,image.height],[240,80]);
  for (const path of ['/images/999/logo.png.webp','/images/240/dashboard.webp','/images/240/media/bad.jpg.webp']) {
    assert.equal((await get(path)).status,404);
  }
});

test('Shared public navigation, quote destinations and scripts work across templates', () => {
  const {Script} = require('node:vm');
  const paths = ['/', '/missing-page', ...Object.keys(pages.sections).map(key=>'/'+key),
    ...pages.defaults.services.map(service=>'/services/'+service.slug),
    ...pages.defaults.blogPosts.map(post=>'/blog/'+post.slug)];
  for (const path of paths) {
    const {html} = pages.render(url(path),pages.defaults);
    assert.equal((html.match(/<h1[ >]/g)||[]).length,1,path);
    assert.match(html,/id="navigation"/);
    assert.match(html,/class="btn" href="(?:#contact|\/contact)">Get a quote/);
    if (html.includes('href="#contact"')) assert.ok(html.includes('id="contact"'),path);
    if (path === '/missing-page') assert.match(html,/content="noindex"/);
    for (const [,source] of html.matchAll(/<script>([^]*?)<\/script>/g)) new Script(source);
  }
});
