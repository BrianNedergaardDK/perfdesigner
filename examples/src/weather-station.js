// Small weather station on perfboard: an ESP32-C3 SuperMini, a BME280 sensor and an OLED display on one I²C bus.
function build({ part, preset, wire, net }) {
	const RED = '#d62828', BLACK = '#222222', YELLOW = '#f2c200', GREEN = '#2a9d48';

	// The sensor faces down and the display faces up, so SCL and SDA run straight between them.
	// The ESP32 is at the bottom edge with USB pointing out: power goes up the left side, the bus up the right.
	part('M1', 'module', 12, 31, 2, preset('ESP32-C3 SuperMini'), 'ESP32-C3 SuperMini');
	part('M2', 'module', 7, 5, 3, preset('BME280'), 'BME280');
	part('M3', 'module', 10, 10, 1, preset('OLED SSD1306'), 'OLED SSD1306');

	wire(BLACK, [6, 30], [1, 30], [1, 9], [7, 9], [7, 10]); // GND: ESP32 to display
	wire(BLACK, [1, 9], [1, 6], [8, 6], [8, 5]); // and on to the sensor
	wire(RED, [6, 29], [2, 29], [2, 8], [7, 8], [8, 8], [8, 10]); // 3.3 V: ESP32 to display
	wire(RED, [7, 8], [7, 5]); // and on to the sensor
	wire(YELLOW, [9, 5], [9, 7], [9, 10]); // SCL
	wire(YELLOW, [9, 7], [15, 7], [15, 29], [12, 29]);
	wire(GREEN, [10, 5], [10, 6], [10, 10]); // SDA
	wire(GREEN, [10, 6], [16, 6], [16, 30], [12, 30]);

	net('GND', 'M1.GND', 'M2.GND', 'M3.GND');
	net('3V3', 'M1.3V3', 'M2.VIN', 'M3.VCC');
	net('SCL', 'M1.GPIO7', 'M2.SCL', 'M3.SCL');
	net('SDA', 'M1.GPIO6', 'M2.SDA', 'M3.SDA');
	return { name: 'ESP32-C3 weather station', board: { cols: 18, rows: 33 } };
}
