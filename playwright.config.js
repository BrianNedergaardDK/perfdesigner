// The tests open perfdesigner.html straight from disk (file://) in the installed Microsoft Edge.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
	testDir: './tests',
	timeout: 15000,
	fullyParallel: true,
	reporter: [['list']],
	use: {
		channel: 'msedge',
		headless: true,
		viewport: { width: 1600, height: 900 },
		screenshot: 'only-on-failure',
		trace: 'retain-on-failure',
	},
});
