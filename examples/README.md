# Example layouts

Open a `.perf.json` file in Perf designer with **Open**.

Each example has a script in `src/` that declares the connections the layout must make. A script either generates the layout or, for a layout drawn by hand in the editor, only describes it. Run `node scripts/build-examples.mjs` to check every layout with the editor's own analysis. The check fails if a declared net is split, two nets are shorted, an undeclared connection exists, or a wire runs over a pin, ends loose or runs under a part.

## Gen7-compatible Marlin controller (`gen7-marlin.perf.json`)

This is a 3D-printer controller on a 50 × 51-hole perfboard, about 13 × 13 cm. It runs [Marlin](https://marlinfw.org) unchanged. The layout was drawn by hand in the editor, and no wire runs under a part.

- **Microcontroller:** ATmega1284P (or ATmega644P) in a DIP-40 socket, 16 MHz crystal.
- **Stepper drivers:** four StepStick sockets (A4988, DRV8825, TMC2208 …). All MS pins are tied to 5 V, which gives 1/16 step on an A4988. All drivers share one enable pin.
- **Hotend:** IRLB8743 logic-level MOSFET with a 220 Ω gate resistor and a 10 k pull-down.
- **Heated bed:** a 2-pin logic output (signal, GND) for an external MOSFET module. Bed currents of 10 A or more are too much for perfboard wiring.
- **Inputs:** two thermistor inputs (4.7 k pull-up, 10 µF) and three endstops for switches that close to GND.
- **5 V supply:** from an MP1584EN buck module set to 5 V **before** it is connected.
- **Connectors:** FTDI serial header with auto-reset (DTR), 1×6 ISP header (MOSI MISO SCK RST 5V GND) for burning the bootloader, and a 12 V fan header that is always on.

**Firmware:**
- Set `#define MOTHERBOARD BOARD_GEN7_14` in Marlin's `Configuration.h`.
- In the Arduino IDE, install the [Sanguino core](https://github.com/Lauszus/Sanguino) and select the board and CPU there.
- Burn the bootloader through the ISP header first. JTAG must be off (fuse JTAGEN unprogrammed), because PC2/PC3 carry the E stepper signals.

**Building notes:**
- Use thick wire for the 12 V and GND paths: the left edge, the rails along the top, and the hotend loop at the bottom left.
- The layout has 52 crossings. Use insulated wire wherever the editor marks a crossing.

The pin assignment follows Marlin's `pins_GEN7_14.h`. Gen7 was designed by Traumflug ([reprap.org/wiki/Gen7](https://reprap.org/wiki/Gen7), CC BY-NC-SA 3.0). This layout was drawn independently for perfboard and does not copy the Gen7 PCB.

## ESP32 LED strip controller (`esp32-led-strip.perf.json`)

This is a Wi-Fi controller for a 12 V RGBW LED strip, on a 48 × 28-hole perfboard, about 12 × 7 cm. It runs [WLED](https://kno.wled.ge). The layout is generated and has 6 crossings. It has not been built and tested yet.

- **Microcontroller:** 30-pin ESP32 DevKit V1 with 1" between the pin rows, in female headers. USB is at the top edge. No wires run near the antenna at the bottom.
- **Channels:** four IRLB8721 MOSFETs that switch the strip's minus side, each with a 220 Ω gate resistor and a 10 k pull-down. The ESP32 gives 3.3 V on the gate, so use a type that is fully specified at 4.5 V or lower and keep each channel below about 2 A.
- **5 V supply:** from an MP1584EN buck module set to 5 V **before** it is connected.
- **Strip:** for an analog strip with a shared 12 V wire (common anode), **not** an addressable one such as WS2812B. Leave W open for an RGB strip.

**WLED settings** (Config → LED Preferences):
- Set the LED type to *PWM RGBW* and the GPIOs to 32, 33, 25 and 26 (R, G, B, W).
- Set the button to GPIO 27, type *Pushbutton*.

**Building notes:**
- Use thick wire for the 12 V path, the GND path and the four blue strip wires.
- Put a fuse that fits your strip in the 12 V supply wire.
- Disconnect the 12 V supply before you plug in USB. Not all ESP32 boards keep the two 5 V supplies apart.

## ESP32-C3 weather station (`weather-station.perf.json`)

A good first project: three modules and a few wires on an 18 × 33-hole perfboard, about 5 × 9 cm. It shows temperature, humidity and air pressure on a small display. The layout is generated and has 3 crossings. It has not been built and tested yet.

- **Microcontroller:** ESP32-C3 SuperMini, powered through USB at the bottom edge.
- **Sensor:** 4-pin BME280 module, placed far from the ESP32 so its heat disturbs the temperature less. A BMP280 looks the same but cannot measure humidity.
- **Display:** 0.96" SSD1306 OLED with I²C, pins at the top. **Check the order printed on yours:** the layout needs GND, VCC, SCL, SDA, and some have GND and VCC swapped.
- **I²C:** GPIO6 is SDA and GPIO7 is SCL. Everything runs on 3.3 V.

**Firmware:** this [ESPHome](https://esphome.io) configuration shows the readings. Add your own `wifi:` section.

```yaml
esphome:
  name: weather-station

esp32:
  board: esp32-c3-devkitm-1

i2c:
  sda: GPIO6
  scl: GPIO7

sensor:
  - platform: bme280_i2c
    address: 0x76 # some modules use 0x77
    update_interval: 30s
    temperature:
      name: Temperature
      id: temp
    humidity:
      name: Humidity
      id: hum
    pressure:
      name: Pressure
      id: pres

font:
  - file: "gfonts://Roboto"
    id: roboto
    size: 18

display:
  - platform: ssd1306_i2c
    model: "SSD1306 128x64"
    address: 0x3C
    lambda: |-
      it.printf(0, 0, id(roboto), "%.1f °C", id(temp).state);
      it.printf(0, 22, id(roboto), "%.0f %%", id(hum).state);
      it.printf(0, 44, id(roboto), "%.0f hPa", id(pres).state);
```
