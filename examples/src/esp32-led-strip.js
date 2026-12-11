// Four-channel RGBW LED strip controller on perfboard: an ESP32 DevKit running WLED and four low-side MOSFETs.
function build({ part, preset, wire, net }) {
	const RED = '#d62828', BLACK = '#222222', ORANGE = '#f77f00', YELLOW = '#f2c200', BLUE = '#1d4ed8';

	// upside down, so the pins in use face the MOSFETs, 5 V and GND are next to the regulator, and USB is at the top edge
	part('M1', 'module', 12, 17, 2, preset('ESP32 DevKit V1'), 'ESP32 DevKit V1');
	part('M2', 'module', 34, 6, 2, preset('MP1584EN'), 'MP1584EN (set to 5 V)');
	part('J1', 'screw', 45, 6, 2, { n: 2 }, '12 V in');
	part('C1', 'cap_elec', 44, 11, 2, { pitch: 2, diam: 10 }, '470µF');
	part('C2', 'cap_elec', 22, 4, 0, { pitch: 1, diam: 5 }, '100µF');
	part('SW1', 'button', 14, 6, 0, {}, 'On/off');
	part('J2', 'screw', 31, 26, 3, { n: 3 }, 'R G B');
	part('J3', 'screw', 37, 26, 3, { n: 2 }, 'W 12V');

	// 12 V: straight down the right edge to the strip, with a branch to the regulator
	wire(RED, [45, 6], [45, 11], [45, 22], [39, 22], [39, 26]);
	wire(RED, [44, 11], [45, 11]);
	wire(RED, [45, 6], [34, 6]);

	// GND: from the terminal down to the MOSFET sources, and along the top to the regulator and the ESP32
	wire(BLACK, [45, 4], [40, 4], [40, 11], [40, 20], [38, 20]);
	wire(BLACK, [42, 11], [40, 11]);
	wire(BLACK, [40, 4], [40, 0], [36, 0], [25, 0], [18, 0], [18, 4], [12, 4]);
	wire(BLACK, [36, 0], [36, 2], [34, 2]);
	wire(BLACK, [25, 0], [25, 2], [27, 2]);
	wire(BLACK, [25, 2], [25, 4], [23, 4]);
	wire(BLACK, [18, 4], [18, 6], [17, 6]);

	// 5 V
	wire(ORANGE, [27, 6], [21, 6], [21, 4], [21, 3], [12, 3]);
	wire(ORANGE, [21, 4], [22, 4]);

	wire(YELLOW, [12, 8], [14, 8]); // button

	// the channels; the lowest ESP32 pin goes to the nearest MOSFET, so the signals never cross
	const channels = [['R', 'D32', 12, 'J2.1', 31, 24], ['G', 'D33', 11, 'J2.2', 33, 23], ['B', 'D25', 10, 'J2.3', 35, 22], ['W', 'D26', 9, 'J3.1', 37, 22]];
	const gnd = ['J1.2', 'C1.−', 'C2.−', 'M1.14', 'M2.IN-', 'M2.OUT-', 'SW1.1', 'SW1.2'];
	const bus = [];
	channels.forEach(([name, pin, row, out, outX, outRow], i) => {
		const x = 18 + 6 * i, c = x - 2, q = `Q${i + 1}`, rg = `R${2 * i + 1}`, rp = `R${2 * i + 2}`;
		part(q, 'to220', x, 18, 0, {}, 'IRLB8721');
		part(rg, 'res', c, 13, 1, { span: 4 }, '220');
		part(rp, 'res_v', c, 19, 1, {}, '10k');
		wire(YELLOW, [12, row], [c, row], [c, 13]);
		wire(YELLOW, [c, 17], [c, 19], [x, 19], [x, 18]);
		wire(BLACK, [x + 2, 18], [x + 2, 20]);
		wire(BLUE, ...(outX === x + 1 ? [[x + 1, 18], [outX, 26]] : [[x + 1, 18], [x + 1, outRow], [outX, outRow], [outX, 26]]));
		bus.push([c, 20], [x + 2, 20]);
		gnd.push(`${q}.3`, `${rp}.2`);
		net(`GPIO_${name}`, `M1.${pin}`, `${rg}.1`);
		net(`GATE_${name}`, `${rg}.2`, `${rp}.1`, `${q}.1`);
		net(`OUT_${name}`, `${q}.2`, out);
	});
	wire(BLACK, ...bus);

	net('12V', 'J1.1', 'C1.+', 'M2.IN+', 'J3.2');
	net('GND', ...gnd);
	net('5V', 'M2.OUT+', 'C2.+', 'M1.VIN');
	net('BUTTON', 'M1.D27', 'SW1.3', 'SW1.4');
	return { name: 'ESP32 LED strip controller', board: { cols: 48, rows: 28 } };
}
