// Gen7-compatible 3D printer controller on perfboard. Runs Marlin unchanged with MOTHERBOARD BOARD_GEN7_14.
// Own layout; the pin assignment follows Marlin's pins_GEN7_14.h (Gen7 by Traumflug, reprap.org/wiki/Gen7).
// The layout itself is drawn by hand in the editor (examples/gen7-marlin.perf.json). This file only declares
// the connections it must make, and build-examples.mjs checks the drawn layout against them.
function build({ net }) {
	const axes = [['X'], ['Y'], ['Z'], ['E']];
	for (const [axis] of axes) {
		net(`${axis}_MOTOR_2B`, `M${axis}.2B`, `J${axis}M.1`);
		net(`${axis}_MOTOR_2A`, `M${axis}.2A`, `J${axis}M.2`);
		net(`${axis}_MOTOR_1A`, `M${axis}.1A`, `J${axis}M.3`);
		net(`${axis}_MOTOR_1B`, `M${axis}.1B`, `J${axis}M.4`);
		net(`${axis}_RST_SLP`, `M${axis}.RST`, `M${axis}.SLP`);
	}

	const mcu = p => `U1.${p}`;
	net('12V', 'J7.2', 'J8.2', 'J9.1', 'U2.IN+', ...axes.flatMap(([a]) => [`M${a}.VMOT`, `C${a}.+`]));
	net('GND', 'J7.1', 'U2.IN-', 'U2.OUT-', 'Q1.3', 'R4.1', 'J9.2', mcu(11), mcu(31), 'C1.2', 'C2.1', 'C3.2', 'C4.2', 'C5.2', 'J1.2', 'J2.2',
		'J3.2', 'J4.2', 'J5.2', 'J6.2', 'J10.6', 'SW1.3', 'SW1.4', 'C7.2', 'C8.2', 'J11.1',
		...axes.flatMap(([a]) => [`M${a}.9`, `M${a}.15`, `C${a}.−`]));
	net('5V', 'U2.OUT+', mcu(10), mcu(30), 'C2.2', 'C3.1', 'R1.1', 'R2.1', 'J10.5', 'R5.2',
		...axes.flatMap(([a]) => [`M${a}.VDD`, `M${a}.MS1`, `M${a}.MS2`, `M${a}.MS3`]));
	net('EN', mcu(34), ...axes.map(([a]) => `M${a}.EN`));
	net('X_STEP', mcu(38), 'MX.STEP'); net('X_DIR', mcu(37), 'MX.DIR');
	net('Y_STEP', mcu(36), 'MY.STEP'); net('Y_DIR', mcu(35), 'MY.DIR');
	net('Z_STEP', mcu(29), 'MZ.STEP'); net('Z_DIR', mcu(28), 'MZ.DIR');
	net('E_STEP', mcu(25), 'ME.STEP'); net('E_DIR', mcu(24), 'ME.DIR');
	net('AREF', mcu(32), 'C1.1');
	net('TEMP_0', mcu(39), 'R1.2', 'C4.1', 'J1.1');
	net('TEMP_BED', mcu(40), 'R2.2', 'C5.1', 'J2.1');
	net('X_STOP', mcu(1), 'J3.1'); net('Y_STOP', mcu(2), 'J4.1'); net('Z_STOP', mcu(3), 'J5.1');
	net('HEATER_BED', mcu(4), 'J6.1');
	net('HEATER_0', mcu(5), 'R3.2');
	net('GATE', 'R3.1', 'Q1.1', 'R4.2');
	net('HOTEND_MINUS', 'Q1.2', 'J8.1');
	net('MOSI', mcu(6), 'J10.1'); net('MISO', mcu(7), 'J10.2'); net('SCK', mcu(8), 'J10.3');
	net('RESET', mcu(9), 'J10.4', 'R5.1', 'SW1.1', 'SW1.2', 'C6.1');
	net('DTR', 'C6.2', 'J11.6');
	net('XTAL2', mcu(12), 'Y1.1', 'C7.1'); net('XTAL1', mcu(13), 'Y1.2', 'C8.1');
	net('RXD', mcu(14), 'J11.4'); net('TXD', mcu(15), 'J11.5');


	return { handmade: true };
}
