const sharp = require('sharp');
const sizes = [64, 150, 240, 300, 480, 600, 900, 1200, 1600];
const local = /^\/(?:logo\.png|service-photos\/[\w-]+\.webp|media\/[a-f0-9]{32}\.(?:png|jpg|webp))$/;

function variant(src, width) {
  return local.test(src) ? '/images/' + width + src + '.webp' : src;
}

function srcset(src, widths) {
  return local.test(src) ? widths.map(w => variant(src, w) + ' ' + w + 'w').join(', ') : '';
}

async function serve(pathname, readOriginal) {
  const match = /^\/images\/(\d{2,4})(\/.+)\.webp$/.exec(pathname);
  if (!match || !sizes.includes(Number(match[1])) || !local.test(match[2])) return {status:404};
  const original = await readOriginal(match[2]);
  if (!original.bytes || !original.type.startsWith('image/')) return {status:404};
  const bytes = await sharp(original.bytes, {limitInputPixels:20000000}).rotate()
    .resize({width:Number(match[1]), withoutEnlargement:true})
    .webp({quality:82}).toBuffer();
  return {bytes,type:'image/webp'};
}

module.exports = {variant, srcset, serve};
