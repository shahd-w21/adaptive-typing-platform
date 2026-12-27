// Unit checks for TypeFlow static SEO assets, route metadata, structured data, and Vercel headers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  PUBLIC_ROUTE_SEO,
  SITE_URL,
  buildStructuredData,
  resolveRouteSeo,
} from '../../src/app/seo.js';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(testDir, '../..');

test('index.html declares canonical, Open Graph, Twitter Card, manifest, and valid JSON-LD', () => {
  const html = fs.readFileSync(path.join(clientRoot, 'index.html'), 'utf8');

  assert.match(html, /<link rel="canonical" href="https:\/\/typeflowx\.vercel\.app\/" \/>/);
  assert.match(html, /<link rel="manifest" href="\/site\.webmanifest" \/>/);
  assert.match(html, /<meta\s+property="og:title"/);
  assert.match(html, /<meta\s+property="og:description"/);
  assert.match(html, /<meta property="og:image" content="https:\/\/typeflowx\.vercel\.app\/og-image\.png"/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image" \/>/);

  const ldMatch = html.match(
    /<script type="application\/ld\+json" data-typeflow-seo="true">([\s\S]*?)<\/script>/,
  );
  assert.ok(ldMatch, 'Expected static JSON-LD script block in index.html');
  const parsed = JSON.parse(ldMatch[1]);
  const types = parsed['@graph'].map((entry) => entry['@type']);
  assert.deepEqual(types, ['Organization', 'WebSite', 'WebApplication', 'FAQPage']);
});

test('public SEO files exist and are valid', () => {
  const robots = fs.readFileSync(path.join(clientRoot, 'public/robots.txt'), 'utf8');
  assert.match(robots, /Sitemap: https:\/\/typeflowx\.vercel\.app\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/api\//);
  assert.match(robots, /Disallow: \/dashboard/);
  assert.match(robots, /Disallow: \/admin/);

  const sitemap = fs.readFileSync(path.join(clientRoot, 'public/sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/typeflowx\.vercel\.app\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/typeflowx\.vercel\.app\/practice<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/typeflowx\.vercel\.app\/about<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/typeflowx\.vercel\.app\/privacy<\/loc>/);

  const manifest = JSON.parse(
    fs.readFileSync(path.join(clientRoot, 'public/site.webmanifest'), 'utf8'),
  );
  assert.equal(manifest.short_name, 'TypeFlow');
  assert.equal(manifest.start_url, '/');
  assert.ok(manifest.icons.length >= 2);

  const ogImageStats = fs.statSync(path.join(clientRoot, 'public/og-image.png'));
  assert.ok(ogImageStats.size > 10_000, 'Expected non-empty OG preview image');
});

test('resolveRouteSeo covers bilingual public routes, canonical dedupe, and noindex private routes', () => {
  for (const routePath of Object.keys(PUBLIC_ROUTE_SEO)) {
    const en = resolveRouteSeo(routePath, 'en');
    const ar = resolveRouteSeo(routePath, 'ar');
    assert.ok(en.title.length > 5);
    assert.ok(en.description.length > 20);
    assert.ok(ar.title.length > 5);
    assert.ok(ar.description.length > 20);
    assert.ok(en.canonicalUrl.startsWith(SITE_URL));
  }

  const howItWorks = resolveRouteSeo('/how-it-works', 'en');
  assert.equal(howItWorks.canonicalUrl, `${SITE_URL}/privacy`);

  for (const privatePath of ['/dashboard', '/admin/users', '/profile', '/practice/session', '/missing']) {
    const meta = resolveRouteSeo(privatePath, 'en');
    assert.equal(meta.robots, 'noindex, nofollow');
    assert.equal(buildStructuredData(meta), null);
  }

  const landingSchema = buildStructuredData(resolveRouteSeo('/', 'en'));
  assert.ok(landingSchema['@graph'].some((node) => node['@type'] === 'FAQPage'));
  const aboutSchema = buildStructuredData(resolveRouteSeo('/about', 'ar'));
  assert.ok(aboutSchema['@graph'].some((node) => node['@type'] === 'BreadcrumbList'));
});

test('vercel.json preserves API rewrite and adds SEO and security headers', () => {
  const config = JSON.parse(fs.readFileSync(path.join(clientRoot, 'vercel.json'), 'utf8'));
  assert.ok(
    config.rewrites.some((rule) => rule.source === '/api/:path*'),
    'Expected /api/:path* rewrite to stay intact',
  );
  assert.ok(
    config.headers.some((entry) =>
      entry.source === '/api/:path*' &&
      entry.headers.some((h) => h.key === 'X-Robots-Tag' && h.value === 'noindex, nofollow'),
    ),
    'Expected X-Robots-Tag noindex on /api/:path*',
  );
  assert.ok(
    config.headers.some((entry) =>
      entry.source === '/(.*)' &&
      entry.headers.some((h) => h.key === 'X-Content-Type-Options' && h.value === 'nosniff'),
    ),
    'Expected security headers on all routes',
  );
});
