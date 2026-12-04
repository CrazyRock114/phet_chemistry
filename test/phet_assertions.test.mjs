import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('PhET Chemistry - Catalog Completeness (42 Simulations Across 7 Categories)', () => {
  const catalogCode = fs.readFileSync(path.join(rootDir, 'js/catalog.js'), 'utf8');
  const mockWindow = {
    PHET_REGISTRY: {},
    registerSim: () => {}
  };

  const evalContext = new Function('window', catalogCode);
  evalContext(mockWindow);

  const catalog = mockWindow.PHET_CATALOG;
  assert.ok(Array.isArray(catalog), 'PHET_CATALOG must be an array');
  assert.equal(catalog.length, 42, 'Must contain exactly 42 chemistry simulations');

  const expectedCategories = {
    atomic: 7,
    molecules: 7,
    reactions: 2,
    states: 7,
    solutions: 7,
    'electro-wave': 4,
    quantum: 8
  };

  const actualCounts = {};
  const ids = new Set();

  for (const sim of catalog) {
    assert.ok(sim.id, 'Every simulation must have an id');
    assert.ok(sim.nameZh, `Sim ${sim.id} must have nameZh`);
    assert.ok(sim.nameEn, `Sim ${sim.id} must have nameEn`);
    assert.ok(sim.category, `Sim ${sim.id} must have category`);
    assert.ok(sim.url, `Sim ${sim.id} must have reference url`);
    assert.ok(sim.summary, `Sim ${sim.id} must have summary description`);

    assert.ok(!ids.has(sim.id), `Duplicate simulation id found: ${sim.id}`);
    ids.add(sim.id);

    actualCounts[sim.category] = (actualCounts[sim.category] || 0) + 1;
  }

  for (const [cat, expectedCount] of Object.entries(expectedCategories)) {
    assert.equal(
      actualCounts[cat],
      expectedCount,
      `Category ${cat} must contain ${expectedCount} simulations (found ${actualCounts[cat]})`
    );
  }
});

test('PhET Chemistry - Simulation Implementation Files Completeness', () => {
  const jsDir = path.join(rootDir, 'js');
  const expectedFiles = [
    'catalog.js',
    'engine.js',
    'sims_atomic.js',
    'sims_molecules.js',
    'sims_quantum.js',
    'sims_reactions_states1.js',
    'sims_solutions2_electrowave.js',
    'sims_states2_solutions1.js'
  ];

  for (const file of expectedFiles) {
    const fullPath = path.join(jsDir, file);
    assert.ok(fs.existsSync(fullPath), `Missing JS file: js/${file}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 1000, `File js/${file} must have valid content (size > 1KB)`);
  }
});

test('PhET Chemistry - Ecosystem Nav Integration in index.html & all-in-one HTML', () => {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.ok(
    indexHtml.includes('https://www.igcse.xyz/ecosystem-nav.js') || indexHtml.includes('https://igcse.xyz/ecosystem-nav.js'),
    'index.html must load ecosystem-nav.js'
  );
  assert.ok(
    indexHtml.includes('<igcse-nav active="phet" sticky>'),
    'index.html must mount <igcse-nav active="phet" sticky>'
  );

  const allSimsHtml = fs.readFileSync(path.join(rootDir, 'phet_chemistry_all_42_sims.html'), 'utf8');
  assert.ok(
    allSimsHtml.includes('https://www.igcse.xyz/ecosystem-nav.js') || allSimsHtml.includes('https://igcse.xyz/ecosystem-nav.js'),
    'phet_chemistry_all_42_sims.html must load ecosystem-nav.js'
  );
  assert.ok(
    allSimsHtml.includes('<igcse-nav active="phet" sticky>'),
    'phet_chemistry_all_42_sims.html must mount <igcse-nav active="phet" sticky>'
  );
});

test('PhET Chemistry - DEFECT-PHET-NAV-ZINDEX-COLLISION Vaccine Assertion', () => {
  const stylesCss = fs.readFileSync(path.join(rootDir, 'styles.css'), 'utf8');
  const allSimsHtml = fs.readFileSync(path.join(rootDir, 'phet_chemistry_all_42_sims.html'), 'utf8');

  // Verify .workspace-overlay z-index is >= 100000 in both files to avoid collision with <igcse-nav> (z-index: 99990)
  const zIndexRegex = /\.workspace-overlay\s*\{[^}]*?z-index:\s*(\d+)/s;
  
  const stylesMatch = stylesCss.match(zIndexRegex);
  assert.ok(stylesMatch, 'styles.css must declare z-index on .workspace-overlay');
  assert.ok(
    parseInt(stylesMatch[1], 10) >= 100000,
    `styles.css .workspace-overlay z-index must be >= 100000 (found ${stylesMatch[1]})`
  );

  const htmlMatch = allSimsHtml.match(zIndexRegex);
  assert.ok(htmlMatch, 'phet_chemistry_all_42_sims.html must declare z-index on .workspace-overlay');
  assert.ok(
    parseInt(htmlMatch[1], 10) >= 100000,
    `phet_chemistry_all_42_sims.html .workspace-overlay z-index must be >= 100000 (found ${htmlMatch[1]})`
  );
});

test('PhET Chemistry - All 42 Simulations Registered in Simulation Registry', () => {
  const mockWindow = {
    PHET_REGISTRY: {},
    SIM_REGISTRY: {},
    __PHET_SIMS__: {},
    __registeredSims: {},
    registerSim(id, impl) {
      this.PHET_REGISTRY[id] = impl;
    }
  };

  const orderedFiles = [
    'js/catalog.js',
    'js/sims_atomic.js',
    'js/sims_molecules.js',
    'js/sims_reactions_states1.js',
    'js/sims_states2_solutions1.js',
    'js/sims_solutions2_electrowave.js',
    'js/sims_quantum.js'
  ];

  for (const relPath of orderedFiles) {
    const code = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    new Function('window', code)(mockWindow);
  }

  const registry = {
    ...mockWindow.__registeredSims,
    ...mockWindow.__PHET_SIMS__,
    ...mockWindow.SIM_REGISTRY,
    ...mockWindow.PHET_REGISTRY
  };

  const missing = [];
  const invalidRender = [];
  for (const sim of mockWindow.PHET_CATALOG) {
    const impl = registry[sim.id];
    if (!impl || typeof impl !== 'object') {
      missing.push(sim.id);
      continue;
    }
    if (typeof impl.render !== 'function' && typeof impl.draw !== 'function') {
      invalidRender.push(sim.id);
    }
  }

  assert.deepEqual(missing, [], `Missing simulation implementations in registry: ${missing.join(', ')}`);
  assert.deepEqual(invalidRender, [], `Simulations missing render/draw function: ${invalidRender.join(', ')}`);
});

test('PhET Chemistry - URL Deep-Link Resolution (?sim= / #sim=) & History Sync', () => {
  const catalogCode = fs.readFileSync(path.join(rootDir, 'js/catalog.js'), 'utf8');
  const catWin = { PHET_REGISTRY: {}, registerSim: () => {} };
  new Function('window', catalogCode)(catWin);
  const catalog = catWin.PHET_CATALOG;

  const engineCode = fs.readFileSync(path.join(rootDir, 'js/engine.js'), 'utf8');
  assert.ok(
    engineCode.includes('new URLSearchParams') && engineCode.includes(".get('sim')"),
    'engine.js must parse ?sim= via URLSearchParams'
  );
  assert.ok(
    engineCode.includes('history.replaceState'),
    'engine.js must synchronize URL state using history.replaceState'
  );

  const noop = () => {};
  const mockEl = {
    style: {},
    classList: { add: noop, remove: noop, toggle: noop },
    addEventListener: noop,
    setAttribute: noop,
    getAttribute: () => '',
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => ({ setTransform: noop, clearRect: noop, save: noop, restore: noop }),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 540 })
  };
  const mockDocument = {
    documentElement: { lang: 'zh-CN' },
    body: { style: {} },
    title: '',
    readyState: 'loading',
    getElementById: () => mockEl,
    querySelectorAll: () => [],
    createElement: () => ({ ...mockEl, appendChild: noop })
  };
  const mockWindow = {
    PHET_CATALOG: catalog,
    PHET_REGISTRY: {},
    location: { href: 'https://phet.igcse.xyz/', search: '', hash: '' },
    history: { replaceState: noop },
    localStorage: { getItem: () => null, setItem: noop },
    addEventListener: noop
  };

  new Function('window', 'document', 'URLSearchParams', 'URL', engineCode)(
    mockWindow,
    mockDocument,
    URLSearchParams,
    URL
  );

  assert.equal(typeof mockWindow.resolveDeepLinkSimId, 'function', 'resolveDeepLinkSimId must be exposed on window');
  assert.equal(mockWindow.resolveDeepLinkSimId('?sim=build-an-atom', '', catalog), 'build-an-atom');
  assert.equal(mockWindow.resolveDeepLinkSimId('?utm=nav&sim=band-structure', '', catalog), 'band-structure');
  assert.equal(mockWindow.resolveDeepLinkSimId('', '#sim=ph-scale', catalog), 'ph-scale');
  assert.equal(mockWindow.resolveDeepLinkSimId('?sim=does-not-exist', '', catalog), null);
  assert.equal(mockWindow.resolveDeepLinkSimId('', '', catalog), null);
});

test('PhET Chemistry - Engine Core Invariants (DPR, Clamped dt, rAF Cleanup) & Bilingual Shell', () => {
  const engineCode = fs.readFileSync(path.join(rootDir, 'js/engine.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const allSimsHtml = fs.readFileSync(path.join(rootDir, 'phet_chemistry_all_42_sims.html'), 'utf8');

  assert.ok(engineCode.includes('setupCanvasDPR'), 'engine.js must preserve setupCanvasDPR');
  assert.ok(engineCode.includes('cancelAnimationFrame(rafId)'), 'engine.js must preserve cancelAnimationFrame(rafId)');
  assert.ok(engineCode.includes('Math.min(0.05, rawDt)'), 'engine.js must preserve clamped dt');
  assert.ok(engineCode.includes('document.documentElement.lang'), 'engine.js must sync document.documentElement.lang');
  assert.ok(engineCode.includes('localStorage'), 'engine.js must persist language in localStorage');
  assert.ok(indexHtml.includes('id="lang-toggle-btn"'), 'index.html must include #lang-toggle-btn');
  assert.ok(allSimsHtml.includes('id="lang-toggle-btn"'), 'phet_chemistry_all_42_sims.html must include #lang-toggle-btn');
});

test('PhET Chemistry - SEO Metadata & LearningResource JSON-LD in index.html', () => {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('name="description"'), 'index.html must include meta description');
  assert.ok(indexHtml.includes('property="og:title"'), 'index.html must include og:title');
  assert.ok(indexHtml.includes('property="og:description"'), 'index.html must include og:description');
  assert.ok(indexHtml.includes('property="og:url"'), 'index.html must include og:url');
  assert.ok(indexHtml.includes('application/ld+json'), 'index.html must include JSON-LD script');
  assert.ok(indexHtml.includes('"@type": "LearningResource"'), 'index.html JSON-LD must declare LearningResource');
});
