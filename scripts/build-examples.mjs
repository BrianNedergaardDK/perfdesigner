// Builds the example layouts in examples/src/*.js into examples/*.perf.json, or checks a hand-made one.
// Each source exports build(api) and runs inside perfdesigner.html, so it can use the editor's own footprints.
// The script checks every layout with the editor's validation and net analysis, compares the nets with the
// connections the source declares, and saves a PNG of the board next to the JSON for a quick look.
//   node scripts/build-examples.mjs [name]
import { chromium } from '@playwright/test';
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'examples', 'src');
const only = process.argv[2];

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1800, height: 1300 } });
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(pathToFileURL(path.join(root, 'perfdesigner.html')).href);
await page.waitForSelector('perf-board svg');

let failed = false;
for (const file of (await readdir(srcDir)).filter(f => f.endsWith('.js'))) {
	const name = file.replace(/\.js$/, '');
	if (only && name !== only)
		continue;
	const source = await readFile(path.join(srcDir, file), 'utf8');
	const jsonPath = path.join(root, 'examples', `${name}.perf.json`);
	const existing = await readFile(jsonPath, 'utf8').catch(() => null);
	const result = await page.evaluate(([source, existing]) => {
		const build = new Function(`${source}\nreturn build;`)();
		const parts = [], wires = [], nets = [];
		let n = 0;
		const api = {
			part(ref, type, x, y, rot = 0, params = {}, value = '') {
				const p = { id: `p${++n}`, ref, type, value, x, y, rot, params };
				parts.push(p);
				return p;
			},
			preset(value) { // module preset params, by its short value
				const m = Footprints.MODULE_PRESETS.find(m => m.value === value);
				if (!m)
					throw new Error(`No module preset ${value}`);
				return { ...m.params };
			},
			wire(color, ...pts) { // a chain of straight wires through the given holes
				for (let i = 1; i < pts.length; i++)
					wires.push({ id: `w${++n}`, x1: pts[i - 1][0], y1: pts[i - 1][1], x2: pts[i][0], y2: pts[i][1], color });
			},
			net(name, ...pins) { nets.push({ name, pins }); },
			pin(spec) { // [x, y] of 'REF.3' (1-based) or 'REF.NAME', for parts placed so far
				const [ref, name] = spec.split('.');
				const part = parts.find(p => p.ref === ref);
				const pins = part && Footprints.pins(part);
				const hit = pins && (/^\d+$/.test(name) ? pins[Number(name) - 1] : pins.find(p => p.name === name));
				if (!hit)
					throw new Error(`No pin ${spec}`);
				return [hit.x, hit.y];
			},
			bounds(ref) { return Footprints.bounds(parts.find(p => p.ref === ref)); },
		};
		const meta = build(api);
		// a hand-made layout (drawn in the editor) is only checked against the declared nets
		if (meta.handmade && !existing)
			throw new Error('A hand-made example needs its .perf.json');
		const { doc, skipped } = Store.sanitize(meta.handmade ? JSON.parse(existing)
			: { format: Store.FORMAT, version: 1, name: meta.name, board: meta.board, parts, wires });
		const problems = [];
		if (skipped)
			problems.push(`${skipped} items skipped`);
		const invalid = Layout.validate(doc);
		if (invalid)
			problems.push(invalid);
		const a = Layout.analyze(doc);
		// pin lookup: 'REF.3' (1-based index) or 'REF.NAME' (first pin with that name)
		const pinAt = spec => {
			const [ref, pin] = spec.split('.');
			const part = doc.parts.find(p => p.ref === ref);
			if (!part)
				throw new Error(`No part ${ref}`);
			const pins = Footprints.pins(part);
			const hit = /^\d+$/.test(pin) ? pins[Number(pin) - 1] : pins.find(p => p.name === pin);
			if (!hit)
				throw new Error(`No pin ${spec}`);
			return hit;
		};
		const netKey = pin => {
			const net = a.netOf(pin.x, pin.y);
			return net ? net.holes.slice().sort().join('|') : `${pin.x},${pin.y}`;
		};
		const seen = new Map();
		for (const net of nets) {
			const keys = new Set(net.pins.map(s => netKey(pinAt(s))));
			if (keys.size > 1) {
				const groups = {};
				for (const s of net.pins)
					(groups[netKey(pinAt(s))] ??= []).push(s);
				problems.push(`net ${net.name} is split: ${Object.values(groups).map(g => g.join(' ')).join('  //  ')}`);
			}
			for (const k of keys) {
				if (seen.has(k) && seen.get(k) !== net.name)
					problems.push(`nets ${seen.get(k)} and ${net.name} are shorted`);
				seen.set(k, net.name);
			}
		}
		// every connected pin must belong to a declared net
		const declared = new Set(nets.flatMap(n => n.pins.map(s => { const p = pinAt(s); return `${p.x},${p.y}`; })));
		for (const part of doc.parts)
			for (const pin of Footprints.pins(part)) {
				const net = a.netOf(pin.x, pin.y);
				if (net && net.pins.length + net.wires.length > 1 && !declared.has(`${pin.x},${pin.y}`))
					problems.push(`undeclared connection at ${part.ref}.${pin.index + 1}${pin.name ? ` (${pin.name})` : ''}`);
			}
		return {
			doc, problems, handmade: !!meta.handmade,
			stats: {
				parts: doc.parts.length, wires: doc.wires.length, crossings: a.crossings.length,
				overPins: a.overPins.map(o => Layout.holeName(o.x, o.y)), dangling: a.dangling.map(([x, y]) => Layout.holeName(x, y)),
				crossingsAt: a.crossings.map(c => `${Layout.colName(Math.round(c.x))}${Math.round(c.y) + 1}${c.overlap ? ' (overlap)' : ''}`),
				underParts: a.underParts.map(u => `${doc.parts.find(p => p.id === u.part).ref}@${Layout.holeName(Math.round((u.x1 + u.x2) / 2), Math.round((u.y1 + u.y2) / 2))}`),
				wireMetres: +(a.wireLength / 1000).toFixed(2),
			},
		};
	}, [source, existing]);

	console.log(`\n${name}: ${JSON.stringify(result.stats)}`);
	for (const p of result.problems)
		console.log(`  ! ${p}`);
	if (result.problems.length || result.stats.overPins.length || result.stats.dangling.length || result.stats.underParts.length)
		failed = true;
	const out = { ...result.doc, modified: undefined };
	delete out.modified;
	await mkdir(path.join(root, 'examples'), { recursive: true });
	if (!result.handmade)
		await writeFile(jsonPath, JSON.stringify(out, null, '\t') + '\n');
	// picture of the board, for review
	await page.evaluate(doc => { Store.replace(doc); }, result.doc);
	await page.waitForTimeout(300);
	await page.locator('perf-board').screenshot({ path: path.join(root, 'test-results', `${name}.png`) });
}
await browser.close();
process.exit(failed ? 1 : 0);
