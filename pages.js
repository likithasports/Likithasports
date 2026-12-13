const path = require('node:path');
const nunjucks = require('nunjucks');
const defaults = require('./views/defaults.json');
const env = nunjucks.configure(path.join(__dirname, 'views'), {autoescape: true});
const categories = {court: 'Courts', field: 'Turfs & tracks', facility: 'Facilities'};
const sections = {'about-us': 'About us', team: 'Team', projects: 'Projects', clients: 'Clients', testimonials: 'Testimonials', blog: 'Blog', contact: 'Contact'};
const publicOrigin = 'https://www.likithasports.in';
const servicePhotos = new Map([
  ['basketball.webp', {
    author: 'Sujaybagi',
    source: 'https://commons.wikimedia.org/wiki/File:BMSCE_Basket-ball_court_(Outdoor).jpg'
  }],
  ['tennis.webp', {
    author: 'Prince Roy',
    source: 'https://commons.wikimedia.org/wiki/File:Outdoor_Tennis_Court_at_THU_2008-5-3.jpg',
    license: 'https://creativecommons.org/licenses/by/2.0/'
  }],
  ['football-truf.webp', null],
  ['pickleball.webp', {
    author: 'Wikideas1',
    source: 'https://commons.wikimedia.org/wiki/File:Outdoor_pickleball_courts.jpg'
  }]
]);
function imageUrl(value) {
  if (servicePhotos.has(value)) return '/service-photos/' + value;
  return value.startsWith('/media/') ? value : 'https://www.likithasports.in/assets/home/' + value;
}
env.addFilter('imageUrl', imageUrl);
env.addFilter('pad', n => String(n).padStart(2, '0'));

function aboutProfileIndexes(cards) {
  const active = card => Boolean(card.image || card.designation);
  return cards.map((_, index) => index)
    .sort((a, b) => Number(active(cards[b])) - Number(active(cards[a])));
}

function render(url, data) {
  const pathname = url.pathname.replace(/\/+$/, '');
  const query = (url.searchParams.get('q') || '').slice(0, 100);
  const terms = query.toLowerCase().trim().split(/\s+/);
  let category = url.searchParams.get('category') || 'all';
  if (category !== 'all' && !Object.hasOwn(categories, category)) {
    if (pathname === '/api/services') return {status: 400, json: {error: 'Unknown category'}};
    category = 'all';
  }
  const published = data.services.filter(s => s.published !== false);
  const services = published.map(s => {
    const search = [s.title, s.summary, categories[s.category], ...s.scope].join(' ').toLowerCase();
    return {...s, photoCredit: servicePhotos.get(s.image), search, matches: (category === 'all' || category === s.category) && terms.every(t => search.includes(t))};
  });
  const matches = published.filter((_, i) => services[i].matches);
  if (pathname === '/api/services') return {json: {services: matches, count: matches.length}};
  const section = pathname.slice(1);
  const detail = services.find(s => pathname === '/services/' + s.slug);
  const blogPosts = (data.blogPosts || []).filter(p => p.published);
  const blogPost = blogPosts.find(p => pathname === '/blog/' + p.slug);
  const isSection = Object.hasOwn(sections, section) || Boolean(blogPost);
  if (pathname && !detail && !isSection) return {status: 404, text: 'Page not found'};
  const slides = data.slides.map(s => ({...s, image: imageUrl(s.image), example: Boolean(servicePhotos.get(s.image))}));
  const related = detail ? services.filter(s => s !== detail).sort((a,b) =>
    Number(b.category === detail.category) - Number(a.category === detail.category)).slice(0,3) : [];
  const projectCards = [];
  if (!pathname || section === 'projects') {
    projectCards.push(...(data.projects || []).filter(project => project.photos.length));
    for (const photo of data.galleries?.projects || []) projectCards.push({photos:[photo]});
    while (section === 'projects' && projectCards.length < 15) projectCards.push({photos:[]});
  }
  const entries = data.entries?.[section] || [];
  const photos = data.galleries?.[section] || [];
  const clientLogos = !pathname || section === 'clients'
    ? (data.entries?.clients || []).filter(entry => entry.image).map(entry => ({image:entry.image, alt:entry.alt || entry.name})).concat(data.galleries?.clients || [])
    : [];
  const emblemIndex = clientLogos.findIndex(logo => logo.image === '/media/a27f60b10c9ef7be6c798000f36356fb.webp');
  if (emblemIndex > 0) {
    const [emblem] = clientLogos.splice(emblemIndex, 1);
    clientLogos.unshift(emblem);
  }
  const html = env.render('home.html', {
    canonical: blogPost?.canonicalUrl || publicOrigin + (pathname || '/'),
    seoTitle: blogPost?.seoTitle,
    hero: data.hero, slides, slidesJson: JSON.stringify(slides).replaceAll('<', '\\u003c'),
    logo: data.logo ? imageUrl(data.logo) : '/logo.png?v=2', categories, services, query, category,
    count: matches.length, detail, selected: detail?.slug, related,
    number: String(services.indexOf(detail) + 1).padStart(2, '0'),
    section: blogPost ? 'blog.html' : isSection ? section + '.html' : null, title: blogPost?.title || detail?.title || sections[section],
    blogPosts, blogPost, metaDescription: blogPost?.summary || (section === 'blog' ? 'Sports infrastructure insights, court construction and maintenance guidance from Likitha Sports.' : undefined),
    revision: data.revision,
    intro: data.pageIntros?.[section] || defaults.pageIntros[section],
    entries: section === 'clients' ? entries.filter(entry => !entry.image) : entries,
    clientLogos,
    projectCards: pathname ? projectCards : projectCards.map(project => ({
      ...project,
      photos: project.photos.filter(photo => photo.image !== '/media/d18c50e38531292c38d4149074dbabe0.jpg')
    })).filter(project => project.photos.length),
    aboutSections: data.aboutSections ?? defaults.aboutSections,
    teamDivisions: [
      {id:'management', title:'Management Team', cards:data.teamCards ?? defaults.teamCards},
      {id:'board', title:'Board Members', cards:data.boardCards ?? defaults.boardCards},
      {id:'team', title:'Team', cards:data.staffCards ?? defaults.staffCards}
    ],
    photos, hasImages: services.some(s => s.image)
  });
  return {html};
}
function verify() {
  const blog = {slug:'sample-article',title:'Sample article',summary:'Sample summary',body:'Sample content',published:true};
  const sample = {...defaults,blogPosts:[blog,{...blog,slug:'private-draft',published:false}]};
  if (!render(new URL('/blog/sample-article','http://localhost'),sample).html.includes('Sample content') || render(new URL('/blog/private-draft','http://localhost'),sample).status !== 404 || !sitemap(sample).includes('/blog/sample-article') || sitemap(sample).includes('/blog/private-draft')) throw Error('Blog routing or publishing check failed');
  for (const route of ['/', ...Object.keys(sections).map(s => '/' + s), ...defaults.services.map(s => '/services/' + s.slug)]) {
    if (!render(new URL(route, 'http://localhost'), defaults).html.includes('</html>')) throw Error('Invalid template ' + route);
  }
}
function sitemap(data) {
  const paths = ['/', ...Object.keys(sections).map(section => '/' + section)];
  paths.push(...data.services.filter(service => service.published !== false).map(service => '/services/' + service.slug));
  paths.push(...(data.blogPosts || []).filter(p => p.published).map(p => '/blog/' + p.slug));
  const entries = paths.map(route => `  <url><loc>${publicOrigin}${route}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
module.exports = {render, verify, defaults, sections, categories, publicOrigin, sitemap, servicePhotos, aboutProfileIndexes};
