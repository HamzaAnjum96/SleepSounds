import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import guidePaths from '../guide/paths.json';
import { BUILTIN_PRESETS, releasableSounds } from '../src/data';
import { SOUND_EDITOR_MODELS } from '../src/components/soundEditorDefs';

const read = (path: string) => readFileSync(path, 'utf8').replaceAll('&amp;', '&');
const guide = read('guide/index.html');
const rain = read('guide/rain/index.html');
const noise = read('guide/noise/index.html');
const index = read('public/llms.txt');

it('uses the Starlight name exactly once in each guide title', () => {
  for (const path of guidePaths) {
    const title = read(path + 'index.html').match(/<title>([^<]+)<\/title>/)?.[1];
    expect(title?.match(/\bStarlight\b/g), path).toEqual(['Starlight']);
  }
});

it('keeps the listening guide and plain-text index aligned with the released library', () => {
  const sounds = releasableSounds(false);
  expect(guide).toContain('All ' + sounds.length + ' sounds');
  for (const { name } of [...sounds, ...BUILTIN_PRESETS]) {
    expect(guide).toContain(name);
    expect(index).toContain(name);
  }
  const scenes = BUILTIN_PRESETS.map(scene => scene.id);
  const links = (html: string) => [...html.matchAll(/href="\/?\?scene=([^"]+)"/g)].map(match => match[1]);
  const targets = scenes.map(id => id + '&start=paused');
  expect(links(guide).sort()).toEqual(targets.sort());
  for (const target of links(rain + noise)) expect(targets).toContain(target);
  const rainLinks = BUILTIN_PRESETS.filter(scene => scene.state.rain.enabled).map(scene => scene.id + '&start=paused');
  expect(links(rain).sort()).toEqual(rainLinks.sort());
});

it('documents every Rain preset and names real tone presets for each noise colour', () => {
  const labels = (id: string) => SOUND_EDITOR_MODELS[id].variants.map(v => v.name);
  expect([...rain.matchAll(/<dt>([^<]+)<\/dt>/g)].map(m => m[1]).sort()).toEqual(labels('rain').sort());
  for (const colour of ['white', 'pink', 'brown']) {
    const presets = labels(colour + '-noise').filter(name => noise.includes('<strong>' + name + '</strong>'));
    expect(presets.length).toBeGreaterThanOrEqual(2);
  }
});

it('publishes canonical URLs in the sitemap and resolves every local plain-text reference', () => {
  const site = 'https://starlight.rest/';
  expect(read('public/robots.txt')).toContain('Sitemap: ' + site + 'sitemap.xml');
  const urls = [...read('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const references = [...index.matchAll(/\]\((https:\/\/starlight\.rest\/[^)]*)\)/g)].map(m => new URL(m[1]));
  expect(new Set(references.map(url => url.origin + url.pathname))).toEqual(new Set(urls));
  for (const { pathname, hash } of references) {
    const doc = read(pathname.endsWith('/') ? pathname.slice(1) + 'index.html' : 'public' + pathname);
    expect(doc).toContain('rel="canonical" href="' + site + pathname.slice(1) + '"');
    if (hash) expect(doc).toContain('id="' + hash.slice(1) + '"');
  }
});

it('matches the guide groups to the filters and checks each preset in the sound guides', () => {
  const grouped = new Map<string, string[]>();
  for (const sound of releasableSounds(false)) {
    if (!grouped.has(sound.category)) grouped.set(sound.category, []);
    grouped.get(sound.category)!.push(sound.name);
  }
  for (const [label, names] of grouped) {
    const row = guide.split('<dt>' + label + '</dt><dd>')[1]?.split('</dd>')[0];
    expect(row?.split(/, | and /).sort(), label).toEqual(names.sort());
  }
  for (const id of ['ocean', 'waterfall', 'stream', 'shower', 'underwater', 'traffic', 'fire', 'leaves', 'dryer', 'vinyl', 'boat', 'drive', 'typing', 'pencil']) {
    const doc = read('guide/' + id + '/index.html');
    for (const preset of SOUND_EDITOR_MODELS[id].variants!) expect(doc).toContain('<dt>' + preset.name + '</dt>');
    expect(guide).toContain('href="/guide/' + id + '/"');
  }
});

it('keeps the previous tent guide address as a redirect to the Rain controls', () => {
  const redirect = read('public/guide/tent/index.html');
  expect(guidePaths).not.toContain('guide/tent/');
  expect(redirect).toContain('http-equiv="refresh" content="0; url=/guide/rain/#tent"');
  expect(redirect).toContain('href="/guide/rain/#tent"');
  expect(rain).toContain('<h2 id="tent" tabindex="-1">');
  const controls = SOUND_EDITOR_MODELS.rain.groups.find(group => group.label === 'tent')!;
  for (const { label } of controls.params) expect(rain.toLowerCase()).toContain('<strong>' + label + '</strong>');
});

it('keeps guide metadata and the text index aligned with each published address', () => {
  for (const path of guidePaths) {
    const html = read(path + 'index.html');
    const page = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    const url = 'https://starlight.rest/' + path;
    expect(page.url, path).toBe(url);
    expect(page.breadcrumb.itemListElement.at(-1).item, path).toBe(url);
    expect(html, path).toContain('id="title" tabindex="-1">' + page.name + '</h1>');
    expect(index, path).toContain('](' + url + ')');
  }
});

it('says the app is free and gives each affiliate its own section with a marked link', () => {
  const page = read('support-us/index.html');
  expect(page).toContain('Starlight is a free app, with nothing behind a paywall.');
  const affiliates = [...page.matchAll(/<section class="affiliate">([\s\S]*?)<\/section>/g)].map(match => match[1]);
  expect(affiliates.length).toBeGreaterThan(0);
  for (const section of affiliates) {
    const [, id, name] = section.match(/<h2 id="([^"]+)" tabindex="-1">([^<]+)<\/h2>/)!;
    expect(page, name).toContain('<a href="#' + id + '">' + name + '</a>');
    expect(section, name).toMatch(/<p class="type">[^<]+<\/p>\s*<p>[^<]+<\/p>/);
    expect(section, name).toMatch(/<a class="visit" href="https:\/\/[^"]+" rel="sponsored">Visit /);
  }
  // Every link that leaves Starlight belongs to an affiliate’s section.
  expect(page.match(/<a [^>]*href="https:/g)).toHaveLength(affiliates.length);
});

it('links each guide to the full Support us address, which the Android reader opens in the browser', () => {
  for (const path of guidePaths) {
    const html = read(path + 'index.html');
    expect(html, path).toContain('<a href="https://starlight.rest/support-us/">Support us</a>');
    expect(html, path).not.toContain('href="/support-us/"');
  }
});
