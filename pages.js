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
const {variant, srcset} = require('./images');
env.addFilter('imageUrl', imageUrl);
env.addFilter('variant', variant);
env.addFilter('srcset', srcset);
env.addFilter('pad', n => String(n).padStart(2, '0'));

function aboutProfileIndexes(cards) {
  const active = card => Boolean(card.image || card.designation);
  return cards.map((_, index) => index)
    .sort((a, b) => Number(active(cards[b])) - Number(active(cards[a])));
}

function publicTeam(data) {
  return [
    ['management','Management Team',data.teamCards ?? defaults.teamCards],
    ['board','Board Members',data.boardCards ?? defaults.boardCards],
    ['team','Team',data.staffCards ?? defaults.staffCards]
  ].map(([id,title,cards]) => ({
    id,title,
    cards:cards.map((card,index) => {
      const name = card.title?.trim() || card.designation?.trim() || card.alt?.trim() || '';
      const words = name.replace(/^(?:sri|smt)\.?\s+|\s+garu$/gi,'').split(/[.\s]+/).filter(Boolean);
      const initials = [words[0],words.length>1 ? words.at(-1) : ''].map(w=>w?.[0]).join('').toUpperCase();
      return {...card,slot:index+1,name,initials};
    }).filter(card=>card.name || card.image || card.description?.trim())
  })).filter(group=>group.cards.length);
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
  if (pathname && !detail && !isSection) return {status:404, html:env.render('home.html',{
    section:'404.html', logo:data.logo ? imageUrl(data.logo) : '/logo.png',
    hasTestimonials:Boolean(data.entries?.testimonials?.length || data.galleries?.testimonials?.length)
  })};
  const slides = data.slides.map(s => ({...s, thumbnail: variant(imageUrl(s.image), 150), image: variant(imageUrl(s.image), 1200), srcset: srcset(imageUrl(s.image), [480, 900, 1200, 1600]), alt: s.alt?.trim() || s.title, example: Boolean(servicePhotos.get(s.image))}));
  const related = detail ? services.filter(s => s !== detail).sort((a,b) =>
    Number(b.category === detail.category) - Number(a.category === detail.category)).slice(0,3) : [];
  const projectCards = [];
  if (!pathname || section === 'projects') {
    projectCards.push(...(data.projects || []).filter(project => project.photos.length));
    for (const photo of data.galleries?.projects || []) projectCards.push({photos:[photo]});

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
  const canonical = blogPost?.canonicalUrl || publicOrigin + (pathname || '/');
  const title = blogPost?.title || detail?.title || sections[section];
  const pageTitle = blogPost?.seoTitle || (title ? title + ' | ' : '') + 'Likitha Sports | Sports Surfaces & Infrastructure';
  const metaDescription = blogPost?.summary || detail?.summary || (section === 'blog'
    ? 'Sports infrastructure insights, court construction and maintenance guidance from Likitha Sports.'
    : data.pageIntros?.[section]?.description) || 'Sports surfaces, courts, turfs and infrastructure for schools, academies and communities. Build your next sports space with Likitha Sports.';
  const logo = data.logo ? imageUrl(data.logo) : '/logo.png';
  const cover = blogPost?.image ? blogPost : detail?.image ? detail : data.slides[0];
  const socialImage = new URL(cover?.image ? imageUrl(cover.image) : logo, publicOrigin).href;
  const organization = {'@type':'Organization', '@id':publicOrigin + '/#organization',
    name:'Likitha Sports', url:publicOrigin + '/', logo:new URL(logo, publicOrigin).href};
  const website = {'@type':'WebSite', '@id':publicOrigin + '/#website', name:organization.name,
    url:organization.url, publisher:{'@id':organization['@id']}};
  const page = {'@type':blogPost ? 'BlogPosting' : 'WebPage', url:canonical, name:pageTitle,
    description:metaDescription, image:socialImage, isPartOf:{'@id':website['@id']},
    ...(blogPost && {headline:blogPost.title, publisher:{'@id':organization['@id']}})};
  const schema = {'@context':'https://schema.org', '@graph':[organization, website, page]};
  const html = env.render('home.html', {
    canonical, title, pageTitle, metaDescription, socialImage,
    socialAlt: cover?.alt || cover?.title || 'Likitha Sports',
    schemaJson: JSON.stringify(schema).replaceAll('<', '\\u003c'),
    analyticsId: /^G-[A-Z0-9]+$/.test(process.env.GA_MEASUREMENT_ID) ? process.env.GA_MEASUREMENT_ID : null,
    hero: data.hero, slides, slidesJson: JSON.stringify(slides).replaceAll('<', '\\u003c'),
    logo, categories, services, query, category,
    count: matches.length, detail, selected: detail?.slug, related,
    number: String(services.indexOf(detail) + 1).padStart(2, '0'),
    section: blogPost ? 'blog.html' : isSection ? section + '.html' : null,
    blogPosts, blogPost,
    revision: data.revision,
    intro: data.pageIntros?.[section] || defaults.pageIntros[section],
    entries: section === 'clients' ? entries.filter(entry => !entry.image) : entries,
    hasTestimonials: Boolean(data.entries?.testimonials?.length || data.galleries?.testimonials?.length),
    clientLogos,
    projectCards: pathname ? projectCards : projectCards.map(project => ({
      ...project,
      photos: project.photos.filter(photo => photo.image !== '/media/d18c50e38531292c38d4149074dbabe0.jpg')
    })).filter(project => project.photos.length),
    aboutSections: data.aboutSections ?? defaults.aboutSections,
    teamDivisions: section === 'team' ? publicTeam(data) : [],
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
