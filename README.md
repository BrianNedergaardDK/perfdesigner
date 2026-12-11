# Perf designer

Plan your perfboard circuit before you solder it. Perf designer is a drag-and-drop layout editor that runs in your browser, all in one HTML file.

![The editor with an LED strip controller open](docs/editor.png)

## Try it

1. Download [`perfdesigner.html`](perfdesigner.html) (the **Download raw file** button).
2. Open it in your browser.

There is nothing to install and no account. Your layout stays in your own browser, and you can save it as a file.

## What it does

- **Parts:** resistors, capacitors, LEDs, transistors, ICs, connectors and more. Resistors show their colour bands, and capacitors their printed code.
- **Modules:** ready-made footprints for Arduino, Pico, ESP32, stepper drivers, buck converters, sensors and displays. You can also define your own.
- **Checks as you draw:** marks crossing wires, wires that run over a pin, loose ends and wires hidden under a part.
- **Safe moves:** moving a group never makes or breaks a connection by accident.
- **Sharing:** save the layout as a file, export it as SVG for your web page, or save the parts list as CSV.

Everything is seen from the front, on purpose. There is no bottom view and only one kind of wire, so a layout stays easy to read while you solder.

## Examples

Download a `.perf.json` file and load it with **Open…**. The [examples page](examples/README.md) has the details of each one.

| | Example | Level |
|---|---|---|
| <img src="docs/weather-station.png" width="200" alt="Weather station layout"> | [ESP32-C3 weather station](examples/weather-station.perf.json): shows temperature, humidity and air pressure | Easy |
| <img src="docs/esp32-led-strip.png" width="200" alt="LED strip controller layout"> | [ESP32 LED strip controller](examples/esp32-led-strip.perf.json): runs WLED on a 12 V RGBW strip | Medium |
| <img src="docs/gen7-marlin.png" width="200" alt="3D printer controller layout"> | [Gen7-compatible 3D printer controller](examples/gen7-marlin.perf.json): runs Marlin | Hard |

The examples pass the editor's checks, but nobody has built them yet. If you do, please tell us how it went.

**Check your own modules before you solder.** The same module is sold in several versions, and the pins are not always in the same order.

## For developers

The whole editor is [`perfdesigner.html`](perfdesigner.html): plain JavaScript with no frameworks and no build step. The tests need [Node.js](https://nodejs.org) and Microsoft Edge:

```sh
npm install
npm test           # run the tests
npm run examples   # check the example layouts
```

## License

[MIT-0](LICENSE): do whatever you like with it. Use it, change it, share it or sell it. You don't have to credit anyone.

Vibe coded by Brian Nedergaard with Claude Opus 5.5.
