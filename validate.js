const sanitizeHtml = require('sanitize-html');
const {fail} = require('./storage');
const {categories, defaults} = require('./pages');
function text(value, label, limit) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) fail(label + ' must contain 1–' + limit + ' characters.');
  return value.trim();
}
function image(value, required = false) {
  if (!value && !required) return null;
  if (typeof value !== 'string' || !/^(?:\/media\/[a-f0-9]{32}\.(?:png|jpg|webp)|[\w-]+\.(?:jpg|png|webp|jpeg))$/.test(value)) fail('Choose a valid website image.');
  return value;
}
function array(value, min, max, label) {
  if (!Array.isArray(value) || value.length < min || value.length > max) fail('Invalid ' + label + ' count.');
  return value;
}
module.exports = function validate(raw) {
  const hero = raw.hero || {};
  const slugs = new Set();
  const services = array(raw.services, 1, 30, 'service').map(s => {
    if (!s || typeof s.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug) || s.slug.length > 70 || slugs.has(s.slug)) fail('Choose a unique service URL.');
    slugs.add(s.slug);
    if (!Object.hasOwn(categories, s.category) || typeof s.published !== 'boolean') fail('Choose a service category and visibility.');
    return {slug:s.slug, category:s.category, published:s.published, title:text(s.title,'Service title',100), summary:text(s.summary,'Summary',300), prompt:text(s.prompt,'Guidance',300), image:image(s.image), scope:array(s.scope,1,6,'scope item').map(v => text(v,'Scope',180))};
  });
  if (!services.some(s => s.published)) fail('Keep at least one service published.');
  const slides = array(raw.slides,1,6,'slide').map(s => ({title:text(s?.title,'Slide title',100), category:text(s.category,'Category',70), alt:text(s.alt,'Description',150), image:image(s.image,true)}));
  const galleries = {};
  for (const page of Object.keys(defaults.galleries)) {
    galleries[page] = array(raw.galleries?.[page] ?? [],0,100,'gallery photo').map(p => ({image:image(p?.image,true), alt:text(p.alt,'Photo description',150)}));
  }
  const aboutSections = array(raw.aboutSections ?? defaults.aboutSections, 0, 50, 'About Us section').map(section => ({
    title: text(section?.title, 'Section heading', 150),
    body: sanitizeHtml(text(section?.body, 'Section content', 30000), {
      allowedTags: ['p','div','br','strong','b','em','i','h3','ul','ol','li','details','summary','address','a'],
      allowedAttributes: {a:['href'], div:[{name:'class',values:['offices']}]},
      allowedSchemes: ['https','http','mailto','tel']
    })
  }));
  const aboutCards = array(raw.aboutCards,6,6,'About Us card').map(card => ({
    title: text(card?.title,'Name',100),
    designation: card.designation ? text(card.designation,'Designation',150) : '',
    description: text(card?.description,'Profile paragraph',5000),
    image: image(card.image),
    alt: card.alt ? text(card.alt,'Photo caption',150) : ''
  }));
  const teamMember = card => ({
    title: card?.title ? text(card.title,'Team member name',100) : '',
    designation: card?.designation ? text(card.designation,'Team member designation',150) : '',
    description: card?.description ? text(card.description,'Team member description',5000) : '',
    image: image(card?.image),
    alt: card?.alt ? text(card.alt,'Team photo description',150) : ''
  });
  const teamCards = array(raw.teamCards ?? defaults.teamCards,6,6,'Management Team member').map(teamMember);
  const boardCards = array(raw.boardCards ?? defaults.boardCards,3,3,'Board member').map(teamMember);
  const staffCards = array(raw.staffCards ?? defaults.staffCards,3,3,'Team member').map(teamMember);
  const projects = raw.projects === undefined ? undefined : array(raw.projects,0,100,'project').map(project => ({
    title:text(project?.title,'Project name',100),
    description:project.description?.trim() ? text(project.description,'Project description',2000) : '',
    photos:array(project.photos,0,100,'project photo').map(p => ({image:image(p?.image,true), alt:text(p.alt,'Photo description',150)}))
  }));
  const pageIntros = {};
  for (const page of Object.keys(defaults.pageIntros)) {
    const intro = raw.pageIntros?.[page] ?? defaults.pageIntros[page];
    pageIntros[page] = {title:text(intro.title,'Page title',100), description:text(intro.description,'Page introduction',500)};
  }
  const entries = {};
  for (const page of ['clients','testimonials']) {
    entries[page] = array(raw.entries?.[page] ?? [],0,100,page).map(entry => ({
      name:text(entry?.name,'Client name',100),
      description:page === 'clients' && !entry.description?.trim() ? '' : text(entry.description,'Entry text',3000),
      image:image(entry.image), alt:entry.alt ? text(entry.alt,'Photo description',150) : ''
    }));
  }
  const blogSlugs = new Set();
  const blogPosts = array(raw.blogPosts ?? [],0,100,'blog post').map(p => {
    if (!p || typeof p.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug) || p.slug.length > 100 || blogSlugs.has(p.slug)) fail('Choose a unique blog URL using lowercase letters, numbers and hyphens.');
    blogSlugs.add(p.slug);
    if (typeof p.published !== 'boolean') fail('Choose blog visibility.');
    const canonicalUrl = p.canonicalUrl ? text(p.canonicalUrl,'Canonical URL',500) : '';
    if (canonicalUrl) { let u; try { u = new URL(canonicalUrl); } catch { fail('Enter a valid canonical URL.'); } if (!u || u.protocol !== 'https:' || u.username || u.password || u.hash) fail('Canonical URL must be HTTPS without credentials or fragment.'); }
    return {seoTitle:p.seoTitle ? text(p.seoTitle,'SEO title',70) : '',author:p.author ? text(p.author,'Author',100) : '',canonicalUrl,slug:p.slug,title:text(p.title,'Blog title',100),summary:text(p.summary,'Blog summary',160),body:text(p.body,'Blog content',30000),published:p.published,image:image(p.image),alt:p.alt ? text(p.alt,'Blog image description',150) : ''};
  });
  return {blogPosts, aboutSections, entries, pageIntros, projects, logo:image(raw.logo), aboutCards, teamCards, boardCards, staffCards, galleries, services, slides, hero:{line1:text(hero.line1,'Headline',60), line2:text(hero.line2,'Headline',60), description:text(hero.description,'Description',300)}};
};
