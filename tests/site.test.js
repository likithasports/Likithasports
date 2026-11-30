const {test} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

test('website, dashboard, authenticated publishing and uploaded media', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'likitha-'));
  const legacyContent = {...require('../views/defaults.json')};
  delete legacyContent.staffCards;
  delete legacyContent.blogPosts;
  legacyContent.services = legacyContent.services.map(service =>
    service.slug === 'beach-volleyball' ? {...service, title:'Beach volleyball'} : service
  );
  legacyContent.boardCards = legacyContent.boardCards.concat(legacyContent.boardCards);
  legacyContent.boardCards[0] = {...legacyContent.boardCards[0],title:'Existing director'};
  legacyContent.teamCards = legacyContent.teamCards.map((card,i)=>({...card,title:'Existing member '+(i+1)}));
  const published = path.join(directory, 'published');
  await fs.mkdir(published);
  await fs.writeFile(path.join(published, '00000000000000000000-legacy.json'), JSON.stringify(legacyContent));
  process.env.CMS_DATA_DIR = directory;
  process.env.CMS_DEV_SETUP = '1';
  delete process.env.CMS_ADMIN_CREDENTIALS;
  delete process.env.VERCEL;
  delete process.env.NODE_ENV;
  const server = http.createServer(require('../server'));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await fs.rm(directory,{recursive:true}); });
  const base = 'http://127.0.0.1:' + server.address().port;
  let cookie, csrf;
  const sendAdminPost = (endpoint,data) => fetch(base+'/api/admin/'+endpoint,{method:'POST',headers:{
    'content-type':'application/json', origin:base, cookie:cookie || '', 'x-csrf-token':csrf || ''
  },body:JSON.stringify(data)});
  for (const endpoint of ['/','/dashboard','/dashboard/team','/dashboard/clients','/dashboard/testimonials','/about-us','/team','/projects','/clients','/testimonials','/services/athletic-track','/logo.png','/healthz']) {
    assert.equal((await fetch(base+endpoint)).status,200,endpoint);
  }
  const teamBefore = await (await fetch(base+'/team')).text();
  const [managementAndBoard, staff] = teamBefore.split('<h2 id="team-heading">Team</h2>');
  const [management, board] = managementAndBoard.split('<h2 id="board-heading">Board Members</h2>');
  assert.equal((board.match(/<figure class="feature-box about-photo">/g) || []).length,3);
  assert.match(board, /Board member 3/);
  assert.match(board, /Existing director/);
  assert.equal((management.match(/<figure class="feature-box about-photo">/g) || []).length,6);
  assert.match(management, /Existing member 6/);
  assert.equal((staff.match(/<figure class="feature-box about-photo">/g) || []).length,3);
  assert.match(teamBefore, /<a href="\/about-us">About us<\/a><a href="\/team" aria-current="page">Team<\/a>/);
  assert.equal((await fetch(base+'/services/missing')).status,404);
  assert.equal((await fetch(base+'/api/services?category=unknown')).status,400);
  assert.equal((await (await fetch(base+'/api/services?q=pool')).json()).count,1);
  const volleyball = await (await fetch(base+'/services/beach-volleyball')).text();
  assert.match(volleyball, /<h1>Volley Ball<\/h1>/);
  assert.equal((await fetch(base+'/api/admin/content')).status,401);
  const sitemap = await fetch(base+'/sitemap.xml');
  assert.match(sitemap.headers.get('content-type'), /^application\/xml/);
  assert.match(await sitemap.text(), /<loc>https:\/\/www\.likithasports\.in\/services\/athletic-track<\/loc>/);
  assert.match(await (await fetch(base+'/robots.txt')).text(), /Sitemap: https:\/\/www\.likithasports\.in\/sitemap\.xml/);
  for (const name of ['basketball.webp','tennis.webp','football-truf.webp','pickleball.webp']) {
    const asset = await fetch(base+'/service-photos/'+name);
    assert.equal(asset.status,200);
    assert.equal(asset.headers.get('content-type'),'image/webp');
  }
  const password = require('node:crypto').randomUUID();
  assert.equal((await sendAdminPost('setup',{password})).status,201);
  const login = await sendAdminPost('login',{password});
  assert.equal(login.status,200);
  cookie = login.headers.get('set-cookie').split(';')[0];
  csrf = (await login.json()).csrf;
  const data = await (await fetch(base+'/api/admin/content',{headers:{cookie}})).json();
  assert.equal((await sendAdminPost('upload',{data:Buffer.from('invalid').toString('base64')})).status,400);
  const file = await fs.readFile(path.join(__dirname,'../assets/logo-transparent.png'));
  const upload = await sendAdminPost('upload',{data:file.toString('base64')});
  assert.equal(upload.status,201);
  const {url} = await upload.json();
  assert.deepEqual(Buffer.from(await (await fetch(base+url)).arrayBuffer()),file);
  const projectUpload = await sendAdminPost('upload',{data:file.toString('base64'),destination:'projects'});
  assert.equal(projectUpload.status,201);
  const projectImage = await projectUpload.json();
  const projectBytes = Buffer.from(await (await fetch(base+projectImage.url)).arrayBuffer());
  const {width,height} = await require('sharp')(projectBytes).metadata();
  assert.deepEqual([width,height],[500,500]);
  data.galleries.projects = [{image:url,alt:'Published project'}];
  data.projects = [{title:'Shuttle Cort',description:'Court project',photos:[
    {image:projectImage.url,alt:'First court photo'}, {image:url,alt:'Second court photo'}
  ]}];
  assert.equal(data.aboutCards.length,6);
  data.aboutCards[3] = {image:url,alt:'Court build',title:'Our team',designation:'Coach',description:'Site team'};
  assert.equal(data.teamCards.length,6);
  assert.equal(data.boardCards.length,3);
  data.boardCards[2] = {image:url,alt:'Board photo',title:'Board profile',designation:'Director',description:'Board biography'};
  assert.equal(data.staffCards.length,3);
  data.staffCards[2] = {image:url,alt:'Staff photo',title:'Staff profile',designation:'Coach',description:'Coordinates training.'};
  data.teamCards[0] = {image:url,alt:'Team photo',title:'Team profile',designation:'Project Lead',description:'Oversees <court> installation.'};
  data.galleries.clients = [{image:url, alt:'Client logo'}];
  data.pageIntros['about-us'].title = 'Updated company title';
  data.aboutSections[0].body = '<p>Edited company history.</p>';
  data.galleries['about-us'] = [{image:url,alt:'About gallery photo'}];
  data.pageIntros.clients.description = 'Published client introduction';
  data.entries.clients = [{name:'Example school', description:'Outdoor court', image:url, alt:'School court'}];
  data.entries.testimonials = [{name:'Example partner', description:'Excellent <work>', image:null, alt:''}];
  data.hero.line1 = 'Published headline';
  const publish = await sendAdminPost('content',data);
  assert.equal(publish.status,200);
  assert.equal((await sendAdminPost('content',data)).status,409);
  const home = await (await fetch(base+'/')).text();
  assert.match(home, /Published headline/);
  assert.ok(home.indexOf('id="home-projects"') > home.indexOf('id="service-cards"'));
  assert.match(home, /aria-label="Scrolling projects"/);
  assert.ok(home.includes(projectImage.url) && home.includes('First court photo') && home.includes('Published project'));
  assert.match(home, /data-home-project-slideshow tabindex/);
  assert.match(home, /Shuttle Court/);
  assert.match(home, /rel="canonical" href="https:\/\/www\.likithasports\.in\/"/);
  const projects = await (await fetch(base+'/projects')).text();
  assert.match(projects, /Published project/);
  assert.doesNotMatch(projects, /Police Sports Complex, Rajahmundry|Sports infrastructure at the SP Office/);
  const clients = await (await fetch(base+'/clients')).text();
  assert.doesNotMatch(clients, /<h2>Our clients<|href="\/projects#police-sports-complex"/);
  assert.ok(clients.includes('Published client introduction') && clients.includes('alt="School court"') && clients.includes(url));
  assert.match(clients, /alt="Client logo"/);
  assert.doesNotMatch(clients, /<figcaption>|<h2>Example school<|>Outdoor court</);
  const testimonials = await (await fetch(base+'/testimonials')).text();
  assert.match(testimonials, /Excellent &lt;work&gt;/);
  assert.doesNotMatch(testimonials, /We will share genuine client feedback/);
  const about = await (await fetch(base+'/about-us')).text();
  for (const value of ['Updated company title','Edited company history.','About gallery photo']) assert.ok(about.includes(value), value);
  assert.doesNotMatch(about, /<figure class="feature-box about-photo">|Site team|Court build/);
  assert.match(about, /Our story/);
  assert.match(about, /Nimmagadda Sports Foundation/);
  assert.match(about, /sreedattasports2007@gmail.com/);
  const team = await (await fetch(base+'/team')).text();
  assert.match(team, /<h3>Team profile<\/h3>/);
  assert.match(team, /Project Lead/);
  assert.match(team, /Oversees &lt;court&gt; installation/);
  assert.match(team, /aria-controls="management-description-1"/);
  assert.match(team, /aria-controls="team-description-3"/);
  assert.match(team, /<h3>Staff profile<\/h3>/);
  assert.ok(team.includes(url));
  assert.doesNotMatch(about, /Team profile/);
  const saved = await (await fetch(base+'/api/admin/content',{headers:{cookie}})).json();
  assert.deepEqual(saved.aboutCards[3],data.aboutCards[3]);
  assert.match(team, /aria-controls="board-description-3"/);
  assert.deepEqual(saved.boardCards[2],data.boardCards[2]);
  assert.deepEqual(saved.staffCards[2],data.staffCards[2]);
  assert.deepEqual(saved.teamCards[0],data.teamCards[0]);
  assert.equal(saved.aboutProfileIndexes.length,6);
  assert.equal(saved.aboutProfileIndexes[0],3);
  const blog = await fetch(base+'/blog');
  assert.equal(blog.status,200);
  assert.match(await blog.text(), /name="robots" content="noindex,follow"/);
  assert.doesNotMatch(await (await fetch(base+'/sitemap.xml')).text(), /\/blog/);
  const blogDashboard = await fetch(base+'/dashboard/blog');
  assert.equal(blogDashboard.status,200);
  assert.equal(blogDashboard.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.match(await blogDashboard.text(), /Blog publishing requirements/);
  assert.deepEqual(saved.blogPosts,[]);

  const postRecord = {id:'a'.repeat(32),status:'draft',slug:'plan-a-school-court',title:'Planning a school sports court',
    author:'Likitha Sports',summary:'A guide for schools developing a sports facility.',body:'',seoTitle:'',
    seoDescription:'',alt:'',relatedPage:'',cover:null,reviewed:false};
  const savedDraft = await postContent([postRecord]);
  assert.equal(savedDraft.blogPosts[0].publishedAt,null);
  assert.equal((await fetch(base+'/blog/'+postRecord.slug)).status,404);
  assert.doesNotMatch(await (await fetch(base+'/blog')).text(), /Planning a school sports court/);
  postRecord.status = 'published';
  const invalid = await postRequest([postRecord]);
  assert.equal(invalid.status,400);
  assert.match((await invalid.json()).error,/Article body is required/);

  const coverUpload = await uploadBlogCover();
  assert.equal(coverUpload.status,201);
  const cover = (await coverUpload.json()).url;
  Object.assign(postRecord, {
    body:'Check access and drainage before confirming the layout.\n\n## Choose a surface\nCompare upkeep and use. <script>article text</script>',
    seoTitle:'How to plan a school sports court | Likitha Sports',
    seoDescription:'Plan a school sports court by checking access, drainage and surface maintenance before you finalise the layout.',
    cover,alt:'School sports court surface',relatedPage:'/services/athletic-track'
  });
  const missingReview = await postRequest([postRecord]);
  assert.equal(missingReview.status,400);
  assert.match((await missingReview.json()).error,/Confirm the editorial review/);
  postRecord.reviewed = true;
  const invalidCover = await postRequest([{...postRecord,cover:projectImage.url}]);
  assert.equal(invalidCover.status,400);
  assert.match((await invalidCover.json()).error,/Upload the cover image using the Blog editor/);

  const publishedPost = (await postContent([postRecord])).blogPosts[0];
  const article = await (await fetch(base+'/blog/'+postRecord.slug+'?source=test')).text();
  assert.ok(article.includes('<title>'+postRecord.seoTitle+'</title>'));
  assert.ok(article.includes('name="description" content="'+postRecord.seoDescription+'"'));
  assert.ok(article.includes('rel="canonical" href="https://www.likithasports.in/blog/'+postRecord.slug+'"'));
  assert.match(article,/<h2>Choose a surface<\/h2>/);
  assert.match(article,/&lt;script&gt;article text&lt;\/script&gt;/);
  assert.match(article,/href="\/services\/athletic-track"/);
  const schema = JSON.parse(article.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
  assert.equal(schema['@type'],'BlogPosting');
  assert.equal(schema.datePublished,publishedPost.publishedAt);
  assert.equal(schema.dateModified,publishedPost.updatedAt);
  assert.equal(schema.image[0],'https://www.likithasports.in'+cover);
  const blogIndex = await (await fetch(base+'/blog')).text();
  assert.ok(blogIndex.includes('href="/blog/'+postRecord.slug+'"'));
  assert.doesNotMatch(blogIndex, /noindex/);
  const publicSitemap = await (await fetch(base+'/sitemap.xml')).text();
  assert.ok(publicSitemap.includes('<loc>https://www.likithasports.in/blog/'+postRecord.slug+'</loc><lastmod>'+publishedPost.updatedAt+'</lastmod>'));

  const duplicate = await postRequest([postRecord,{...postRecord,id:'b'.repeat(32),slug:'different-slug',title:'A different article'}]);
  assert.equal(duplicate.status,400);
  assert.match((await duplicate.json()).error,/SEO title must be unique/);
  assert.equal((await postRequest([{...postRecord,slug:'changed-slug'}])).status,400);
  assert.equal((await postRequest([])).status,400);
  const unchangedPost = (await postContent([postRecord])).blogPosts[0];
  assert.equal(unchangedPost.updatedAt,publishedPost.updatedAt);
  await postContent([{...postRecord,status:'draft'}]);
  assert.equal((await fetch(base+'/blog/'+postRecord.slug)).status,404);
  assert.doesNotMatch(await (await fetch(base+'/sitemap.xml')).text(), /\/blog/);
  const republishedPost = (await postContent([postRecord])).blogPosts[0];
  assert.equal(republishedPost.publishedAt,publishedPost.publishedAt);
  assert.ok(republishedPost.updatedAt > publishedPost.updatedAt);
  assert.equal((await sendAdminPost('logout',{})).status,200);

  async function postContent(blogPosts) {
    const response = await postRequest(blogPosts);
    const result = await response.json();
    assert.equal(response.status,200,result.error);
    saved.revision = result.revision;
    return result;
  }
  function postRequest(blogPosts) {
    return sendAdminPost('content',{revision:saved.revision,blogPosts});
  }
  function uploadBlogCover() {
    return sendAdminPost('upload',{data:file.toString('base64'),destination:'blog'});
  }
});
