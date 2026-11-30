const path = require('node:path');
const nunjucks = require('nunjucks');
const defaults = require('./views/defaults.json');
const blog = require('./blog');
const env = nunjucks.configure(path.join(__dirname, 'views'), {autoescape: true});
const categories = {court: 'Courts', field: 'Turfs & tracks', facility: 'Facilities'};
const sections = {'about-us': 'About us', team: 'Team', projects: 'Projects', clients: 'Clients', testimonials: 'Testimonials', blog: 'Blog', contact: 'Contact'};
const publicOrigin = 'https://www.likithasports.in';
const blogDate = new Intl.DateTimeFormat('en-IN', {dateStyle: 'long', timeZone: 'Asia/Kolkata'});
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
  const isSection = Object.hasOwn(sections, section);
  const isBlogIndex = section === 'blog';
  const isBlog = isBlogIndex || pathname.startsWith('/blog/');
  const blogPosts = isBlog ? blog.publishedPosts(data.blogPosts).map(post => ({
    ...post, url: blog.articleUrl(post), date: blogDate.format(new Date(post.publishedAt)),
    modifiedDate: blogDate.format(new Date(post.updatedAt))
  })) : [];
  const post = blogPosts.find(post => post.url === pathname);
  if (pathname && !detail && !isSection && !post) return {status: 404, text: 'Page not found'};

  const canonical = publicOrigin + (pathname || '/');
  let blogSeo;
  if (post) {
    post.blocks = blog.bodyBlocks(post.body);
    post.relatedUrl = post.relatedPage;
    const service = services.find(service => '/services/' + service.slug === post.relatedUrl);
    post.relatedLabel = service?.title || blog.relatedPages[post.relatedUrl];
    if (!post.relatedLabel) {
      post.relatedUrl = '/projects';
      post.relatedLabel = blog.relatedPages[post.relatedUrl];
    }
    const image = publicOrigin + post.cover;
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      mainEntityOfPage: canonical,
      headline: post.title,
      description: post.seoDescription,
      image: [image],
      author: {'@type': post.author === 'Likitha Sports' ? 'Organization' : 'Person', name: post.author},
      publisher: {'@type': 'Organization', name: 'Likitha Sports', url: publicOrigin},
      datePublished: post.publishedAt,
      dateModified: post.updatedAt
    };
    blogSeo = {
      title: post.seoTitle, description: post.seoDescription, image,
      schema: JSON.stringify(schema).replaceAll('<', '\\u003c')
    };
  } else if (isBlogIndex) {
    blogSeo = {...blog.intro, title: blog.intro.title + ' | Likitha Sports', noindex: blogPosts.length === 0};
  }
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
  const clientLogos = section === 'clients'
    ? entries.filter(entry => entry.image).map(entry => ({image:entry.image, alt:entry.alt || entry.name})).concat(photos)
    : [];
  const emblemIndex = clientLogos.findIndex(logo => logo.image === '/media/a27f60b10c9ef7be6c798000f36356fb.webp');
  if (emblemIndex > 0) {
    const [emblem] = clientLogos.splice(emblemIndex, 1);
    clientLogos.unshift(emblem);
  }
  const html = env.render('home.html', {
    canonical, blogSeo, blogIntro: blog.intro, blogPosts, post, isBlog, isBlogIndex,
    hero: data.hero, slides, slidesJson: JSON.stringify(slides).replaceAll('<', '\\u003c'),
    logo: data.logo ? imageUrl(data.logo) : '/logo.png?v=2', categories, services, query, category,
    count: matches.length, detail, selected: detail?.slug, related,
    number: String(services.indexOf(detail) + 1).padStart(2, '0'),
    section: post ? 'blog-post.html' : isSection ? section + '.html' : null, title: detail?.title || sections[section],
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
  for (const route of ['/', ...Object.keys(sections).map(s => '/' + s), ...defaults.services.map(s => '/services/' + s.slug)]) {
    if (!render(new URL(route, 'http://localhost'), defaults).html.includes('</html>')) throw Error('Invalid template ' + route);
  }
}
function sitemap(data) {
  const posts = blog.publishedPosts(data.blogPosts);
  const paths = ['/', ...Object.keys(sections).filter(section => section !== 'blog' || posts.length).map(section => '/' + section)];
  paths.push(...data.services.filter(service => service.published !== false).map(service => '/services/' + service.slug));
  const urls = paths.map(route => `  <url><loc>${publicOrigin}${route}</loc></url>`);
  for (const post of posts) {
    urls.push(`  <url><loc>${publicOrigin}${blog.articleUrl(post)}</loc><lastmod>${post.updatedAt}</lastmod></url>`);
  }
  const entries = urls.join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
module.exports = {render, verify, defaults, sections, categories, publicOrigin, sitemap, servicePhotos, aboutProfileIndexes};
