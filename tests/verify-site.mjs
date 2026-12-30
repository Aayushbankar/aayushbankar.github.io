import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');

function walkHtml(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkHtml(full));
    } else if (entry.name.endsWith('.html') && !entry.name.startsWith('google')) {
      results.push(full);
    }
  }
  return results;
}

describe('Built Portfolio SEO, Artifacts & wdiff v0.4.4 Integrity', () => {
  const htmlFiles = walkHtml(DIST);

  it('builds at least 20 static HTML pages', () => {
    assert.ok(htmlFiles.length >= 20, `Expected >=20 HTML files, got ${htmlFiles.length}`);
  });

  it('every non-redirect HTML page has complete SEO meta tags and valid JSON-LD', () => {
    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, 'utf8');
      if (html.includes('http-equiv="refresh"')) continue;
      const rel = path.relative(DIST, file);
      assert.match(html, /<title>[^<]+<\/title>/, `${rel} missing <title>`);
      assert.match(html, /<meta name="description" content="[^"]+"/, `${rel} missing meta description`);
      assert.match(html, /<meta name="keywords" content="[^"]+"/, `${rel} missing meta keywords`);
      assert.match(html, /<meta name="robots" content="[^"]+"/, `${rel} missing meta robots`);
      assert.match(html, /<link rel="canonical" href="https:\/\/aayushbankar\.github\.io/, `${rel} missing canonical URL`);
      assert.match(html, /<meta property="og:title" content="[^"]+"/, `${rel} missing og:title`);
      assert.match(html, /<meta name="twitter:card" content="summary_large_image"/, `${rel} missing twitter:card`);

      const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      assert.ok(ldMatches.length >= 1, `${rel} missing JSON-LD`);
      for (const m of ldMatches) {
        assert.doesNotThrow(() => JSON.parse(m[1]), `${rel} has invalid JSON-LD`);
      }
    }
  });

  it('ships valid WeightDiff v0.4.4 paper and conference slide PDFs', () => {
    for (const pdf of ['papers/WeightDiff_v0.4.4_Paper.pdf', 'papers/WeightDiff_v0.4.4_Conference_Slides.pdf']) {
      const full = path.join(DIST, pdf);
      assert.ok(fs.existsSync(full), `Missing ${pdf}`);
      const buf = fs.readFileSync(full);
      assert.ok(buf.length > 100_000, `${pdf} unexpectedly small (${buf.length} bytes)`);
      assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-', `${pdf} missing %PDF- header`);
    }
  });

  it('homepage embeds WdiffLab, dynamic 05 field notes, and has zero stale v0.3.0 metrics', () => {
    const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
    assert.ok(html.includes('data-wdiff-lab'), 'Homepage missing WdiffLab');
    assert.ok(html.includes('wdiff v0.4.4'), 'Homepage missing wdiff v0.4.4');
    assert.ok(html.includes('Field Notes (5)'), 'Homepage missing dynamic Field Notes (5)');
    assert.ok(!html.includes('Vulnerability Field Notes (4)'), 'Homepage still has stale Field Notes (4)');
    assert.ok(!html.includes('All 4 Field Notes'), 'Homepage still has stale All 4 Field Notes');
  });

  it('wdiff system & research pages reflect v0.4.4 verified claims without removed modules', () => {
    for (const rel of ['systems/wdiff/index.html', 'research/wdiff-diff-llm-weights/index.html']) {
      const html = fs.readFileSync(path.join(DIST, rel), 'utf8');
      assert.ok(html.includes('v0.4.4'), `${rel} missing v0.4.4`);
      assert.ok(html.includes('290/290'), `${rel} missing 290/290`);
      assert.ok(html.includes('/papers/WeightDiff_v0.4.4_Paper.pdf'), `${rel} missing Paper PDF link`);
      assert.ok(html.includes('/papers/WeightDiff_v0.4.4_Conference_Slides.pdf'), `${rel} missing Slides PDF link`);
      assert.ok(!html.includes('v0.3.0'), `${rel} has stale v0.3.0`);
      assert.ok(!html.includes('235/235'), `${rel} has stale 235/235`);
      assert.ok(!html.includes('Riemannian geodesics'), `${rel} still claims removed Riemannian geodesics`);
      assert.ok(!html.includes('persistent homology'), `${rel} still claims removed persistent homology`);
    }
  });

  it('internal links on homepage and wdiff pages resolve in dist/', () => {
    for (const rel of ['index.html', 'systems/wdiff/index.html', 'research/wdiff-diff-llm-weights/index.html']) {
      const html = fs.readFileSync(path.join(DIST, rel), 'utf8');
      const hrefs = [...html.matchAll(/href="(\/[^"#?]+)"/g)].map((m) => m[1]);
      for (const href of hrefs) {
        const clean = href.replace(/\/+$/, '');
        const candidates = [
          path.join(DIST, clean),
          path.join(DIST, clean, 'index.html'),
          path.join(DIST, `${clean}.html`),
        ];
        const exists = candidates.some((c) => fs.existsSync(c));
        assert.ok(exists, `${rel} has broken internal link: ${href}`);
      }
    }
  });

  it('sitemap-index.xml and llms.txt are present and updated', () => {
    assert.ok(fs.existsSync(path.join(DIST, 'sitemap-index.xml')), 'Missing sitemap-index.xml');
    const llms = fs.readFileSync(path.join(DIST, 'llms.txt'), 'utf8');
    assert.ok(llms.includes('v0.4.4'), 'llms.txt missing v0.4.4');
    assert.ok(llms.includes('290/290'), 'llms.txt missing 290/290');
  });
});
