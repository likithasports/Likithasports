const intro = {
  title: 'Sports Infrastructure Blog',
  description: 'Practical guides from Likitha Sports on planning sports courts, choosing surfaces and maintaining facilities for schools, academies and communities.'
};

const relatedPages = {
  '/projects': 'View sports infrastructure projects',
  '/contact': 'Discuss your sports facility project'
};

const fields = {
  title: ['Article title', 100],
  slug: ['URL slug', 70],
  author: ['Author', 100],
  summary: ['Summary', 300],
  body: ['Article body', 12000],
  seoTitle: ['SEO title', 65],
  seoDescription: ['Meta description', 160],
  alt: ['Cover image alt text', 150],
  relatedPage: ['Related page', 100]
};
const maxPosts = 50;

function articleUrl(post) {
  return '/blog/' + post.slug;
}

function publishedPosts(posts = []) {
  return posts.filter(post => post.status === 'published')
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

function bodyBlocks(body) {
  return body.trim().split(/\r?\n/).reduce((blocks, line) => {
    const text = line.trim();
    const previous = blocks.at(-1);
    const heading = /^(#{2,3})\s+(.+)$/u.exec(text);
    if (heading) blocks.push({type: heading[1] === '##' ? 'h2' : 'h3', text: heading[2]});
    else if (!text) {
      if (previous && previous.type !== 'gap') blocks.push({type: 'gap'});
    } else if (previous?.type === 'p') previous.text += ' ' + text;
    else blocks.push({type: 'p', text});
    return blocks;
  }, []).filter(block => block.type !== 'gap');
}

function validatePosts(raw, previousPosts, serviceLinks, fail) {
  if (!Array.isArray(raw) || raw.length > maxPosts) fail('Blog supports up to ' + maxPosts + ' posts.');
  const previous = new Map(previousPosts.map(post => [post.id, post]));
  const ids = new Set();
  const slugs = new Set();
  const uniqueFields = {title: new Set(), seoTitle: new Set(), seoDescription: new Set()};
  const now = new Date().toISOString();

  const posts = raw.map(input => {
    if (!input || typeof input.id !== 'string' || !/^[a-f0-9]{32}$/.test(input.id) || ids.has(input.id)) {
      fail('Each blog post needs a unique ID.');
    }
    ids.add(input.id);
    if (!['draft', 'published'].includes(input.status)) fail('Choose Draft or Published for each blog post.');
    const publishing = input.status === 'published';
    const label = typeof input.title === 'string' && input.title.trim() ? input.title.trim().slice(0, 100) : 'Untitled post';
    const invalid = message => fail('Blog — ' + label + '. ' + message);
    const old = previous.get(input.id);

    const post = {id: input.id, status: input.status};
    for (const [key, [name, limit]] of Object.entries(fields)) {
      if (typeof input[key] !== 'string' || input[key].trim().length > limit) invalid(name + ' must be text up to ' + limit + ' characters.');
      post[key] = input[key].trim();
      if (publishing && !post[key]) invalid(name + ' is required to publish.');
    }

    if (old?.publishedAt && old.slug !== post.slug) invalid('The URL slug is locked after first publication.');
    if (post.slug) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)) invalid('Use lowercase letters, numbers and single hyphens in the URL slug.');
      if (slugs.has(post.slug)) invalid('Use a unique URL slug.');
      slugs.add(post.slug);
    }

    post.cover = input.cover || null;
    if (post.cover !== null && (typeof post.cover !== 'string' || !/^\/media\/[a-f0-9]{32}\.webp$/.test(post.cover))) {
      invalid('Upload a cover image using the Blog editor.');
    }
    post.reviewed = input.reviewed === true;
    post.publishedAt = old?.publishedAt ?? null;
    post.updatedAt = old?.updatedAt ?? null;

    if (publishing) {
      const blocks = bodyBlocks(post.body);
      if (!blocks.some(block => block.type === 'h2') || !blocks.some(block => block.type === 'p')) {
        invalid('Write at least one paragraph and add a section heading that starts with ## and a space.');
      }
      if (!post.cover) invalid('Upload a cover image.');
      if (!Object.hasOwn(relatedPages, post.relatedPage) && !serviceLinks.has(post.relatedPage)) {
        invalid('Choose a related public page.');
      }
      if (!post.reviewed) invalid('Confirm the editorial review before publishing.');
      for (const [key, used] of Object.entries(uniqueFields)) {
        const normalized = post[key].normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ');
        if (used.has(normalized)) invalid(fields[key][0] + ' must be unique among published posts.');
        used.add(normalized);
      }
      post.publishedAt ??= now;
      const changed = old?.status !== 'published' || Object.keys(fields).some(key => post[key] !== old[key]) || post.cover !== old.cover;
      if (changed) post.updatedAt = now;
    }
    return post;
  });

  for (const old of previousPosts) {
    if (old.publishedAt && !ids.has(old.id)) fail('Previously published blog posts must be kept as drafts to reserve their URLs.');
  }
  return posts;
}

module.exports = {articleUrl, bodyBlocks, fields, intro, maxPosts, publishedPosts, relatedPages, validatePosts};
