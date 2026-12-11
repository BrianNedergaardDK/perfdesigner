// Tests for perfdesigner.html. The page is opened from disk (file://), and each test has its own empty localStorage.
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const PAGE_URL = pathToFileURL(path.resolve(__dirname, '..', 'perfdesigner.html')).href;

async function open(page, storage = null) {
	const errors = [];
	page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
	page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
	page.on('filechooser', () => { });
	if (storage)
		await page.addInitScript(s => {
			if (!sessionStorage.getItem('__seeded')) {
				localStorage.setItem('perfdesigner.layout', JSON.stringify(s));
				sessionStorage.setItem('__seeded', '1');
			}
		}, storage);
	await page.goto(PAGE_URL);
	await expect(page.locator('perf-board svg')).toBeVisible();
	return errors;
}

const at = (page, x, y) => page.evaluate(([x, y]) => document.querySelector('perf-board').holeToClient(x, y), [x, y]);
const doc = page => page.evaluate(() => Store.doc);

async function drag(page, from, to) {
	const a = await at(page, ...from), b = await at(page, ...to);
	await page.mouse.move(a.x, a.y);
	await page.mouse.down();
	await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
	await page.mouse.move(b.x, b.y, { steps: 4 });
	await page.mouse.up();
}

async function click(page, x, y) {
	const p = await at(page, x, y);
	await page.mouse.click(p.x, p.y);
}

const layout = (parts = [], wires = []) => ({ format: 'perfdesigner-layout', version: 1, name: 'Test', board: { cols: 30, rows: 20 }, parts, wires });
const res = (id, ref, x, y) => ({ id, type: 'res', ref, value: '10k', x, y, rot: 0, params: { span: 4 } });

test('place a resistor, draw a wire and move the resistor – the wire follows', async ({ page }) => {
	const errors = await open(page);
	await page.getByRole('button', { name: 'Resistor, horizontal' }).click();
	await click(page, 2, 2);
	await page.keyboard.press('Escape');
	let d = await doc(page);
	expect(d.parts).toHaveLength(1);
	expect(d.parts[0]).toMatchObject({ type: 'res', ref: 'R1', x: 2, y: 2 });

	await page.keyboard.press('w');
	await drag(page, [6, 2], [10, 2]);
	d = await doc(page);
	expect(d.wires).toHaveLength(1);
	expect(d.wires[0]).toMatchObject({ x1: 6, y1: 2, x2: 10, y2: 2 });

	await page.keyboard.press('v');
	await drag(page, [4, 2], [4, 5]);
	d = await doc(page);
	expect(d.parts[0]).toMatchObject({ x: 2, y: 5 });
	expect(d.wires[0]).toMatchObject({ x1: 6, y1: 5, x2: 10, y2: 2 });

	await page.keyboard.press('Control+z');
	d = await doc(page);
	expect(d.parts[0]).toMatchObject({ x: 2, y: 2 });
	expect(d.wires[0]).toMatchObject({ x1: 6, y1: 2 });
	expect(errors).toEqual([]);
});

test('a wire end can be dragged to another hole, and the layout survives a reload', async ({ page }) => {
	const errors = await open(page, layout([res('p1', 'R1', 2, 2)], [{ id: 'w1', x1: 6, y1: 2, x2: 10, y2: 2, color: '#d62828' }]));
	await drag(page, [10, 2], [10, 6]);
	let d = await doc(page);
	expect(d.wires[0]).toMatchObject({ x1: 6, y1: 2, x2: 10, y2: 6 });
	await page.reload();
	d = await doc(page);
	expect(d.wires[0]).toMatchObject({ x2: 10, y2: 6 });
	expect(d.parts).toHaveLength(1);
	expect(errors).toEqual([]);
});

test('dragging a joint moves all wire ends in the hole; Shift+drag moves only one', async ({ page }) => {
	const wires = [
		{ id: 'w1', x1: 2, y1: 2, x2: 6, y2: 2, color: '#d62828' },
		{ id: 'w2', x1: 6, y1: 2, x2: 6, y2: 8, color: '#222222' },
		{ id: 'w3', x1: 10, y1: 2, x2: 6, y2: 2, color: '#1d4ed8' },
	];
	const errors = await open(page, layout([], wires));
	await drag(page, [6, 2], [7, 4]);
	let d = await doc(page);
	expect(d.wires.map(w => [w.x1, w.y1, w.x2, w.y2])).toEqual([[2, 2, 7, 4], [7, 4, 6, 8], [10, 2, 7, 4]]);
	await page.keyboard.down('Shift');
	await drag(page, [7, 4], [8, 6]);
	await page.keyboard.up('Shift');
	d = await doc(page);
	const moved = d.wires.filter(w => (w.x1 == 8 && w.y1 == 6) || (w.x2 == 8 && w.y2 == 6));
	expect(moved).toHaveLength(1);
	expect(d.wires.filter(w => (w.x1 == 7 && w.y1 == 4) || (w.x2 == 7 && w.y2 == 4))).toHaveLength(2);
	await page.keyboard.press('Control+z');
	await page.keyboard.press('Control+z');
	d = await doc(page);
	expect(d.wires.map(w => [w.x1, w.y1, w.x2, w.y2])).toEqual(wires.map(w => [w.x1, w.y1, w.x2, w.y2]));
	expect(errors).toEqual([]);
});

test('click by click draws a chain of wires', async ({ page }) => {
	const errors = await open(page);
	await page.keyboard.press('w');
	await click(page, 1, 1);
	await click(page, 5, 1);
	await click(page, 5, 4);
	await click(page, 5, 4); // the same hole again stops
	await click(page, 8, 8); // starts nothing new until clicked again
	const d = await doc(page);
	expect(d.wires.map(w => [w.x1, w.y1, w.x2, w.y2])).toEqual([[1, 1, 5, 1], [5, 1, 5, 4]]);
	expect(errors).toEqual([]);
});

test('an invalid move (pins in the same hole) is rolled back', async ({ page }) => {
	const errors = await open(page, layout([res('p1', 'R1', 2, 2), res('p2', 'R2', 2, 4)]));
	await drag(page, [4, 4], [4, 2]);
	const d = await doc(page);
	expect(d.parts[1]).toMatchObject({ x: 2, y: 4 });
	await expect(page.locator('perf-status .hint')).toContainText('same hole');
	expect(errors).toEqual([]);
});

test('moving a group never changes connections', async ({ page }) => {
	const errors = await open(page, layout([res('p1', 'R1', 2, 2)], [
		{ id: 'w1', x1: 6, y1: 2, x2: 6, y2: 8, color: '#222222' }, // in R1's pin: stretches along
		{ id: 'w2', x1: 10, y1: 4, x2: 14, y2: 4, color: '#d62828' },
		{ id: 'w3', x1: 2, y1: 3, x2: 2, y2: 9, color: '#1d4ed8' },
	]));
	// dragging R1 so its pin lands on the end of w2 would connect them: rolled back
	await drag(page, [4, 2], [8, 4]);
	let d = await doc(page);
	expect(d.parts[0]).toMatchObject({ x: 2, y: 2 });
	await expect(page.locator('perf-status .hint')).toContainText('change the connections');
	// arrow keys: one hole down puts R1's pin 1 on the end of w3: also refused
	await page.keyboard.press('ArrowDown');
	d = await doc(page);
	expect(d.parts[0]).toMatchObject({ x: 2, y: 2 });
	// a move that keeps the connections is fine, and w1 follows the pin
	await page.keyboard.press('ArrowUp');
	d = await doc(page);
	expect(d.parts[0]).toMatchObject({ x: 2, y: 1 });
	expect(d.wires[0]).toMatchObject({ x1: 6, y1: 1, x2: 6, y2: 8 });
	// selecting the wire alone and moving it away from the pin would break the connection
	await page.keyboard.press('Escape');
	await drag(page, [6, 6], [8, 6]);
	d = await doc(page);
	expect(d.wires[0]).toMatchObject({ x1: 6, y1: 1, x2: 6, y2: 8 });
	expect(errors).toEqual([]);
});

test('wires under a part body are flagged, a short way out from its own pin is not', async ({ page }) => {
	const errors = await open(page, layout([
		{ id: 'p1', type: 'dip', ref: 'U1', value: '', x: 4, y: 4, rot: 0, params: { pins: 8, width: 3 } },
	], [
		{ id: 'w1', x1: 2, y1: 5, x2: 10, y2: 5, color: '#222222' }, // straight through the IC
		{ id: 'w2', x1: 4, y1: 4, x2: 1, y2: 4, color: '#d62828' }, // out from pin 1 to the left: fine
		{ id: 'w3', x1: 4, y1: 7, x2: 2, y2: 8, color: '#d62828' }, // out from pin 4 at a slant: fine
		{ id: 'w4', x1: 4, y1: 6, x2: 7, y2: 6, color: '#1d4ed8' }, // pin 3 to pin 6 across the body
	]));
	const under = await page.evaluate(() => Layout.analyze(Store.doc).underParts.map(u => u.wire).sort());
	expect(under).toEqual(['w1', 'w4']);
	await expect(page.locator('perf-status')).toContainText('Under parts: 2');
	await expect(page.locator('perf-board .mk-under')).toHaveCount(2);
	expect(errors).toEqual([]);
});

test('crossings, loose ends and connections are shown', async ({ page }) => {
	const errors = await open(page, layout([res('p1', 'R1', 2, 2)], [
		{ id: 'w1', x1: 6, y1: 2, x2: 6, y2: 8, color: '#222222' },
		{ id: 'w2', x1: 4, y1: 5, x2: 9, y2: 5, color: '#d62828' },
	]));
	await expect(page.locator('perf-status')).toContainText('Crossings: 1');
	await expect(page.locator('perf-status')).toContainText('Loose ends: 3');
	const p = await at(page, 6, 8);
	await page.mouse.move(p.x, p.y);
	await expect(page.locator('perf-status .hover')).toContainText('G9');
	await expect(page.locator('perf-status .hover')).toContainText('R1.2');
	expect(errors).toEqual([]);
});

test('a module is placed via the dialog and rotated together with its wire', async ({ page }) => {
	const errors = await open(page, layout([], [{ id: 'w1', x1: 5, y1: 3, x2: 12, y2: 3, color: '#222222' }]));
	await page.getByRole('button', { name: 'Module…' }).click();
	const dlg = page.locator('popup-module dialog');
	await dlg.getByLabel('Preset').selectOption({ label: 'TMC2208 StepStick (2×8)' });
	await dlg.getByLabel('Pin names').fill('EN, MS1, MS2');
	await dlg.getByRole('button', { name: 'Place' }).click();
	await click(page, 5, 3);
	await page.keyboard.press('Escape');
	let d = await doc(page);
	expect(d.parts[0]).toMatchObject({ type: 'module', value: 'TMC2208', ref: 'M1', x: 5, y: 3, params: { n: 8, spacing: 5, rows: 2, w: 15, l: 20 } });
	await page.keyboard.press('r');
	d = await doc(page);
	expect(d.parts[0].rot).toBe(1);
	const pin1 = await page.evaluate(() => Footprints.pins(Store.doc.parts[0])[0]);
	expect(d.wires[0]).toMatchObject({ x1: pin1.x, y1: pin1.y });
	await expect(page.locator('perf-board .pinlbl', { hasText: 'MS1' })).toHaveCount(1);
	expect(errors).toEqual([]);
});

test('save to file and load it again', async ({ page }, testInfo) => {
	const errors = await open(page, layout([res('p1', 'R1', 2, 2)], [{ id: 'w1', x1: 6, y1: 2, x2: 10, y2: 2, color: '#d62828' }]));
	const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save file' }).click()]);
	expect(download.suggestedFilename()).toBe('Test.perf.json');
	const file = testInfo.outputPath('Test.perf.json');
	await download.saveAs(file);

	page.once('dialog', dlg => dlg.accept());
	await page.getByRole('button', { name: 'New', exact: true }).click();
	expect((await doc(page)).parts).toHaveLength(0);

	const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open…' }).click()]);
	await chooser.setFiles(file);
	await expect.poll(async () => (await doc(page)).parts.length).toBe(1);
	const d = await doc(page);
	expect(d.name).toBe('Test');
	expect(d.wires[0]).toMatchObject({ x1: 6, y1: 2, x2: 10, y2: 2 });
	expect(errors).toEqual([]);
});

test('screenshot with all component types', async ({ page }, testInfo) => {
	const parts = [];
	let x = 1;
	const types = ['res', 'res_v', 'pot', 'cap_cer', 'cap_film', 'cap_elec', 'diode', 'led', 'to92', 'to220'];
	types.forEach((type, i) => parts.push({ id: 'p' + i, type, ref: '', value: '', x: 2 + (i % 5) * 6, y: 3 + Math.floor(i / 5) * 5, rot: 0, params: {} }));
	parts.push({ id: 'a', type: 'dip', ref: 'U9', value: 'NE555', x: 2, y: 13, rot: 0, params: { pins: 8, width: 3 } });
	parts.push({ id: 'b', type: 'header', ref: 'J1', value: '', x: 8, y: 13, rot: 0, params: { n: 4, rows: 2 } });
	parts.push({ id: 'c', type: 'screw', ref: 'J2', value: '12V', x: 13, y: 13, rot: 0, params: { n: 2 } });
	parts.push({ id: 'd', type: 'jst', ref: 'J3', value: 'Motor', x: 17, y: 13, rot: 0, params: { n: 4 } });
	parts.push({ id: 'e', type: 'button', ref: 'SW1', value: '', x: 20, y: 13, rot: 0, params: {} });
	parts.push({ id: 'f', type: 'xtal', ref: 'Y1', value: '16MHz', x: 26, y: 13, rot: 0, params: {} });
	parts.push({ id: 'g', type: 'pad', ref: 'TP1', value: '', x: 27, y: 17, rot: 0, params: {} });
	parts.push({ id: 'h', type: 'module', ref: 'M1', value: 'TMC2208', x: 31, y: 2, rot: 0, params: { rows: 2, n: 8, spacing: 5, names: 'EN,MS1,MS2,PDN,PDN,CLK,STEP,DIR,GND,VIO,A2,A1,B1,B2,GND,VM' } });
	parts.push({ id: 'i', type: 'module', ref: 'M2', value: 'ESP32', x: 30, y: 12, rot: 3, params: { rows: 2, n: 15, spacing: 10, names: '' } });
	parts.push({ id: 'k', type: 'header_f', ref: 'J4', value: '', x: 2, y: 19, rot: 1, params: { n: 8, rows: 1 } });
	const wires = [
		{ id: 'w1', x1: 6, y1: 3, x2: 8, y2: 3, color: '#d62828' },
		{ id: 'w2', x1: 7, y1: 1, x2: 7, y2: 8, color: '#222222' },
		{ id: 'w3', x1: 31, y1: 2, x2: 26, y2: 2, color: '#f2c200' },
		{ id: 'w4', x1: 13, y1: 13, x2: 13, y2: 18, color: '#c9ced3' },
	];
	const errors = await open(page, { ...layout(parts, wires), board: { cols: 48, rows: 22 } });
	await page.screenshot({ path: testInfo.outputPath('perf.png') });
	await page.getByRole('button', { name: 'Parts list' }).click();
	await expect(page.locator('popup-bom dialog')).toContainText('NE555');
	await page.screenshot({ path: testInfo.outputPath('perf-bom.png') });
	expect(errors).toEqual([]);
});

test('SVG export: self-contained file without selection and warnings', async ({ page }, testInfo) => {
	const errors = await open(page, layout([res('p1', 'R1', 2, 2)], [
		{ id: 'w1', x1: 6, y1: 2, x2: 6, y2: 8, color: '#222222' },
		{ id: 'w2', x1: 4, y1: 5, x2: 9, y2: 5, color: '#d62828' },
	]));
	await page.keyboard.press('Control+a');
	const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export SVG' }).click()]);
	expect(download.suggestedFilename()).toBe('Test.svg');
	const file = testInfo.outputPath('Test.svg');
	await download.saveAs(file);
	const svg = require('fs').readFileSync(file, 'utf8');
	expect(svg).toContain('<svg');
	expect(svg).toContain('width="81.3mm"');
	expect(svg).toContain('<title>Test</title>');
	expect(svg).not.toMatch(/class=|data-|stroke:\s*rgb\(77, 171, 247\)/); // no classes, data attributes or selection colour
	expect(svg).toContain('stroke:rgb(214, 40, 40)'); // the red wire

	// the file can be shown as an image
	await page.goto(require('url').pathToFileURL(file).href);
	await page.screenshot({ path: testInfo.outputPath('export.png') });
	expect(errors).toEqual([]);
});

test('colour code: values are parsed and encoded both ways', async ({ page }) => {
	const errors = await open(page);
	const r = await page.evaluate(() => {
		const enc = (v, n) => { const e = ColourCode.encode(ColourCode.parse(v), n); return e && [...e.digits, e.mult, e.exact].join(' '); };
		return {
			parse: ['4k7', '4.7k', '4,7 kΩ', '10k', '1M', '2R2', '470', '0.47', '100 ohm', 'abc', ''].map(v => ColourCode.parse(v)),
			enc: [enc('4k7', 4), enc('10k', 4), enc('2R2', 4), enc('1M', 4), enc('4k75', 4), enc('4k75', 5), enc('0.1', 4)],
			fmt: [4700, 10000, 2.2, 1e6, 0.47, 47 * 0.1].map(v => ColourCode.format(v)),
		};
	});
	expect(r.parse).toEqual([4700, 4700, 4700, 10000, 1e6, 2.2, 470, 0.47, 100, null, null]);
	expect(r.enc).toEqual([
		'yellow violet red true', 'brown black orange true', 'red red gold true', 'brown black green true',
		'yellow grey red false', 'yellow violet green brown true', 'brown black silver true',
	]);
	expect(r.fmt).toEqual(['4.7k', '10k', '2.2', '1M', '0.47', '4.7']);
	expect(errors).toEqual([]);
});

test('colour code picker: typing a value sets the bands, picking a band sets the value', async ({ page }, testInfo) => {
	const errors = await open(page, layout([res('p1', 'R1', 2, 2)]));
	const c = await at(page, 4, 2);
	await page.mouse.click(c.x, c.y);
	const props = page.locator('perf-props');
	await props.getByLabel('Value').fill('4k7');
	await props.getByLabel('Value').press('Enter');
	await expect(props.getByLabel('1st digit')).toHaveValue('yellow');
	await expect(props.getByLabel('2nd digit')).toHaveValue('violet');
	await expect(props.getByLabel('Multiplier')).toHaveValue('red');
	await expect(props.getByLabel('Tolerance')).toHaveValue('gold');

	await props.getByLabel('Multiplier').selectOption('orange');
	expect((await doc(page)).parts[0].value).toBe('47kΩ');
	await props.getByLabel('Bands').selectOption('5');
	await expect(props.getByLabel('3rd digit')).toHaveValue('black');
	await expect(props.getByLabel('Multiplier')).toHaveValue('red');
	await props.getByLabel('Tolerance').selectOption('brown');
	const d = await doc(page);
	expect(d.parts[0]).toMatchObject({ value: '47kΩ', params: { bands: 5, tol: 'brown' } });
	await expect(page.locator('perf-props perf-colour-code .hint')).toHaveText('47kΩ ±1 %');
	// the board shows the bands on the resistor body (5 bands + body)
	await expect(page.locator('perf-board .parts g.part rect:not(.hit):not(.selbox)')).toHaveCount(6);
	await page.screenshot({ path: testInfo.outputPath('colour-code.png') });
	expect(errors).toEqual([]);
});

test('capacitor code: parsed, encoded and decoded', async ({ page }) => {
	const errors = await open(page);
	const r = await page.evaluate(() => ({
		parse: ['100n', '100nF', '0.1µ', '0.1uF', '4n7', '22p', '2.2 µF', '10', 'abc'].map(v => CapCode.parse(v)),
		code: ['100n', '22p', '4n7', '1µ', '4.7p', '4.75n'].map(v => { const e = CapCode.encode(CapCode.parse(v)); return e && `${e.code} ${e.exact}`; }),
		decode: ['104', '104K', '220', '479', '475j', '12', '107'].map(c => CapCode.decode(c)),
		fmt: [100000, 22, 4700, 1e6, 2.2e6].map(v => CapCode.format(v)),
		norm: [['res', '4k7'], ['res', '100 ohm'], ['cap_cer', '0.1u'], ['cap_elec', '100u 25V'], ['cap_elec', '100uF'], ['led', 'red']].map(([t, v]) => Values.normalize(t, v)),
	}));
	expect(r.parse).toEqual([100000, 100000, 100000, 100000, 4700, 22, 2200000, null, null]);
	expect(r.code).toEqual(['104 true', '220 true', '472 true', '105 true', '479 true', '482 false']);
	expect(r.decode).toEqual([{ pf: 100000, tol: null }, { pf: 100000, tol: 'K' }, { pf: 22, tol: null }, { pf: 4.7, tol: null }, { pf: 4700000, tol: 'J' }, null, null]);
	expect(r.fmt).toEqual(['100nF', '22pF', '4.7nF', '1µF', '2.2µF']);
	expect(r.norm).toEqual(['4.7kΩ', '100Ω', '100nF', '100µ 25V', '100µF', 'red']);
	expect(errors).toEqual([]);
});

test('capacitor code picker: a typed code sets the value and is printed on the part', async ({ page }, testInfo) => {
	const errors = await open(page, layout([{ id: 'c1', type: 'cap_cer', ref: 'C1', value: '', x: 3, y: 3, rot: 0, params: { pitch: 2 } }]));
	const c = await at(page, 4, 3);
	await page.mouse.click(c.x, c.y);
	const props = page.locator('perf-props');
	await props.getByLabel('Code').fill('104k');
	await props.getByLabel('Code').press('Enter');
	let d = await doc(page);
	expect(d.parts[0]).toMatchObject({ value: '100nF', params: { tolLetter: 'K' } });
	await expect(props.getByLabel('Code')).toHaveValue('104K');
	await expect(page.locator('perf-cap-code .hint')).toHaveText('10 × 10⁴ pF = 100nF ±10 %');
	await expect(page.locator('perf-board .parts text')).toHaveText('104K');

	await props.getByLabel('Value').fill('4u7');
	await props.getByLabel('Value').press('Enter');
	await expect(props.getByLabel('Code')).toHaveValue('475K');
	expect((await doc(page)).parts[0].value).toBe('4.7µF');
	await expect(page.locator('perf-board .labels text', { hasText: 'C1' })).toHaveText('C1 4.7µF');
	await page.screenshot({ path: testInfo.outputPath('cap-code.png') });
	expect(errors).toEqual([]);
});

test('left menu: Select, Wire and wire colours', async ({ page }, testInfo) => {
	const errors = await open(page);
	const palette = page.locator('perf-palette');
	await expect(palette.getByRole('button', { name: 'Select' })).toHaveClass(/active/);
	await palette.getByRole('button', { name: 'Wire colour: Blue' }).click();
	await expect(palette.getByRole('button', { name: 'Draw wire' })).toHaveClass(/active/);
	await expect(palette.getByRole('button', { name: 'Select' })).not.toHaveClass(/active/);
	await drag(page, [1, 1], [6, 1]);
	expect((await doc(page)).wires[0].color).toBe('#1d4ed8');
	await palette.getByRole('button', { name: 'Select' }).click();
	await expect(palette.getByRole('button', { name: 'Draw wire' })).not.toHaveClass(/active/);
	await expect(page.locator('perf-toolbar').getByRole('button', { name: 'Wire' })).toHaveCount(0);
	await page.screenshot({ path: testInfo.outputPath('menu.png') });
	expect(errors).toEqual([]);
});

test('module presets: every name list fits its pins, and gaps leave holes free', async ({ page }, testInfo) => {
	const errors = await open(page);
	const bad = await page.evaluate(() => Footprints.MODULE_PRESETS.slice(1).filter(m => {
		const names = Footprints.splitNames(m.params.names);
		return names.length !== m.params.rows * m.params.n || new Set(names.filter(n => n !== '-')).size < 1;
	}).map(m => m.label));
	expect(bad).toEqual([]);

	// a few presets placed through the dialog
	await page.evaluate(() => Actions.resizeBoard(60, 40));
	const place = async (label, x, y) => {
		await page.getByRole('button', { name: 'Module…' }).click();
		const dlg = page.locator('popup-module dialog');
		await dlg.getByLabel('Preset').selectOption({ label });
		await dlg.getByRole('button', { name: 'Place' }).click();
		await click(page, x, y);
		await page.keyboard.press('Escape');
	};
	await page.evaluate(() => document.querySelector('perf-board').fit());
	await place('Raspberry Pi Pico / Pico W / Pico 2 (2×20)', 2, 4);
	await place('ESP32 DevKit V1, 30 pins (2×15)', 14, 6);
	await place('TMC2209 StepStick (2×8)', 30, 4);
	await place('LM2596 / XL4015 buck converter', 30, 20);
	await place('BME280 / BMP280 (1×4)', 52, 4);
	const d = await doc(page);
	expect(d.parts.map(p => p.value)).toEqual(['Raspberry Pi Pico', 'ESP32 DevKit V1', 'TMC2209', 'LM2596', 'BME280']);
	const pins = await page.evaluate(() => Store.doc.parts.map(p => Footprints.pins(p).map(q => q.name)));
	expect(pins[3]).toEqual(['IN+', 'IN-', 'OUT-', 'OUT+']);
	expect(pins[0].slice(0, 3)).toEqual(['GP0', 'GP1', 'GND']);
	expect(pins[0].at(-1)).toBe('VBUS');
	expect(pins[2]).toEqual(['EN', 'MS1', 'MS2', 'SPREAD', 'PDN_UART', 'PDN_UART', 'STEP', 'DIR', 'GND', 'VIO', 'M1B', 'M1A', 'M2A', 'M2B', 'GND', 'VM']);
	await page.screenshot({ path: testInfo.outputPath('modules.png') });
	expect(errors).toEqual([]);
});

test('module presets: pin 1 and the last pin match the makers\' pinouts', async ({ page }) => {
	const errors = await open(page);
	const ends = await page.evaluate(() => Object.fromEntries(Footprints.MODULE_PRESETS.slice(1).map(m => {
		const pins = Footprints.get('module').pins(Footprints.params({ type: 'module', params: m.params }));
		return [m.value, `${pins[0].name}…${pins.at(-1).name}`];
	})));
	expect(ends).toMatchObject({
		'Arduino Nano': 'D13…D12', 'Pro Micro': 'TX0…RAW', 'Raspberry Pi Pico': 'GP0…VBUS',
		'ESP32 DevKit V1': 'EN…D23', 'ESP32-DevKitC': '3V3…GND', 'NodeMCU v2': 'A0…D0', 'D1 mini': 'RST…TX',
		'ESP32-C3 SuperMini': 'GPIO5…5V', 'XIAO': 'D0…5V', 'Blue Pill': 'B12…G',
		A4988: 'EN…VMOT', DRV8825: 'EN…VMOT', TMC2208: 'EN…VM', TMC2209: 'EN…VM', TB6612FNG: 'VM…PWMA',
		MT3608: 'VOUT+…VIN+', XL6009: 'IN+…OUT+', 'HC-SR04': 'VCC…GND', MAX485: 'RO…VCC', TP4056: 'IN+…OUT+', BME280: 'VIN…SDA', 'OLED SSD1306': 'SDA…GND', 'HC-05': 'STATE…EN', BH1750: 'ADDR…VCC',
		'MPU-6050': 'VCC…INT', DS3231: '32K…GND', ADS1115: 'VDD…A3', INA219: 'VCC…VIN+', 'LCD 1602 I²C': 'GND…SCL', 'Micro SD': 'GND…CS',
	});
	expect(errors).toEqual([]);
});

test('example layouts load without problems', async ({ page }) => {
	const fs = require('fs');
	const dir = path.resolve(__dirname, '..', 'examples');
	const files = fs.readdirSync(dir).filter(f => f.endsWith('.perf.json'));
	expect(files.length).toBeGreaterThan(0);
	const errors = await open(page);
	for (const file of files) {
		const result = await page.evaluate(text => {
			const { doc, skipped } = Store.sanitize(JSON.parse(text));
			const a = Layout.analyze(doc);
			return { skipped, invalid: Layout.validate(doc), overPins: a.overPins.length, dangling: a.dangling.length, underParts: a.underParts.length };
		}, fs.readFileSync(path.join(dir, file), 'utf8'));
		expect(result, file).toEqual({ skipped: 0, invalid: null, overPins: 0, dangling: 0, underParts: 0 });
	}
	expect(errors).toEqual([]);
});
