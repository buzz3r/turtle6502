# The Pixel Chip in hardware: a real 65C02 with a Raspberry Pi Pico 2

> **Status: untested design.** This is a plan for a future build. Nothing on this
> page has been built or run yet. Expect mistakes in the wiring, the PIO program
> and the timing. We will build it in the future and correct this page then.

The goal: run the programs from the Pixel Chip exercises unchanged on a real
65C02. A Raspberry Pi Pico 2 (RP2350) takes the place of the emulated Pixel
Chip (`src/machine/pixel.ts`) and of all memory.

## The idea

- The **W65C02S** executes the program. There are no RAM or ROM chips.
- A **PIO state machine** on the Pico runs every bus cycle and generates PHI2.
- **Core 0** is the memory (a 64 KB array) and the Pixel Chip's registers at
  `$D000–$D0FF`. The PIO gives it the address of each cycle, and it answers with
  the data byte or stores the written byte. `DRAW` and `CLS` change this array
  directly, exactly as in `pixel.ts`.
- **Core 1** draws the screen (`$0200–$02FF`) on an OLED 60 times a second,
  scans the keypad and plays the buzzer.

Because the Pico generates the clock, the bus waits whenever core 0 is late.
The design cannot miss a cycle; at worst it runs slower.

Three 74HC245 buffers let the address bus (16 lines) and the data bus (8 lines)
share 8 GPIO pins. The Pico reads the low address byte, the high address byte
and the data byte one after another.

## Block diagram

```
 ┌──────────────┐  A0–A7   ┌───────────┐ /OE_AL ◀──── GP8  ┐
 │  W65C02S     ├─────────▶│ 74HC245   │                   │ PIO
 │  (static     │          │ U2  →Pico ├──┐                │ side-set
 │   core!)     │  A8–A15  ├───────────┤  │                │ pins
 │              ├─────────▶│ U3  →Pico │  │ /OE_AH ◀─ GP9  │
 │              │          └───────────┘  │                │
 │              │  D0–D7   ┌───────────┐  │ GP0–GP7        │
 │              │◀────────▶│ U4   ↔    │◀─┤ shared bus     │
 │              │   RWB ──▶│ DIR       │  │                │
 │              │          └───────────┘  │ /OE_D  ◀─ GP10 │
 │         PHI2 │◀──────────────────────────────────  GP11 ┘
 │          RWB ├──────────────────────────────────▶  GP12  (PIO jmp pin)
 │         IRQB │◀──────────────────────────────────  GP13  (core 0)
 │         RESB │◀──────────────────────────────────  GP14
 │ RDY,NMIB,BE, │── 10k pull-ups to 3.3 V
 │ SOB          │
 └──────────────┘                      ┌───────────────────────────┐
                                       │ Raspberry Pi Pico 2       │
   ┌────────────────┐  I2C1 GP26/27    │  PIO0 SM0: bus cycle      │
   │ SSD1306 128×64 │◀─────────────────┤  core 0: mem[65536] +     │
   └────────────────┘                  │          Pixel Chip regs  │
   ┌────────────────┐  GP16–22, GP28   │  core 1: OLED, keypad,    │
   │ 4×4 keypad 0–F │◀────────────────▶┤          buzzer           │
   └────────────────┘                  │  USB: load programs       │
   ┌────────────────┐  PWM GP15        │                           │
   │ piezo buzzer   │◀─────────────────┤                           │
   └────────────────┘                  └───────────────────────────┘
```

- U2 and U3 always pass the address toward the Pico (DIR tied so).
- U4's direction comes from the CPU's RWB pin, so the Pico only switches its
  `/OE`.
- Everything runs at 3.3 V from the Pico's 3V3 OUT pin.

## Pin map

All 26 GPIO pins of the Pico 2 are used.

| GP | Function | Why it goes here |
|---|---|---|
| 0–7 | Shared bus BUS0–7 | PIO `in`/`out` pins must be consecutive |
| 8, 9, 10, 11 | /OE_AL, /OE_AH, /OE_D, PHI2 | The 4 PIO side-set pins must be consecutive |
| 12 | RWB | PIO `jmp pin` |
| 13 | IRQB | Set by core 0. Open drain, with a pull-up |
| 14 | RESB | Pulsed low to start a loaded program |
| 15 | Buzzer | PWM 7B |
| 16–22, 28 | Keypad, 4 rows + 4 columns | |
| 26, 27 | I2C1 SDA, SCL | OLED |

To free pins later, replace the keypad matrix with a TCA8418 keypad controller
on the same I2C bus (frees 8 pins).

## One bus cycle

```
PHI2 low
  wait for the address to settle
  U3 on → read A8–A15 → U3 off
  U2 on → read A0–A7  → U2 off
PHI2 high, read RWB
  CPU reads:   core 0 looks up the byte, the Pico drives it on the bus,
               U4 on, PHI2 low (the CPU latches the byte), U4 off
  CPU writes:  U4 on, read D0–D7, U4 off, PHI2 low,
               core 0 stores the byte (RAM or a Pixel Chip register)
```

## The PIO program (sketch, untested)

```
; side-set (GP8..11): bit0 /OE_AL, bit1 /OE_AH, bit2 /OE_D, bit3 PHI2
; in/out base = GP0 (8 pins), jmp pin = GP12 (RWB), ISR shifts left, no autopush
.program bus6502
.side_set 4
.wrap_target
    mov osr, null        side 0b0111 [1] ; PHI2 low, all buffers off
    out pindirs, 8       side 0b0111 [1] ; bus = input, address settles
    nop                  side 0b0101 [1] ; U3 on
    in pins, 8           side 0b0101     ; A8–A15
    nop                  side 0b0110 [1] ; U2 on
    in pins, 8           side 0b0110     ; A0–A7
    jmp pin, cpu_reads   side 0b1111     ; PHI2 high; RWB = 1 → the CPU reads
cpu_writes:
    nop                  side 0b1011 [1] ; U4 on, data settles
    in pins, 8           side 0b1011     ; D0–D7
    set x, 1             side 0b1011
    in x, 1              side 0b0111     ; flag 1 = write; PHI2 low
    push block           side 0b0111     ; word = A<<9 | D<<1 | 1
    jmp end              side 0b0111
cpu_reads:
    in null, 1           side 0b1111     ; flag 0 = read
    push block           side 0b1111     ; word = A<<1
    pull block           side 0b1111     ; wait for core 0's byte; PHI2 stays high
    out pins, 8          side 0b1111
    mov osr, ~null       side 0b1111
    out pindirs, 8       side 0b1111     ; drive the bus
    nop                  side 0b1011 [1] ; U4 on, the byte reaches the CPU
    nop                  side 0b0011 [1] ; PHI2 low: the CPU latches it, U4 still on (hold time)
end:
.wrap
```

With 4 side-set bits, only delays of `[0]` or `[1]` are left. The wait times
come from the state machine's clock divider instead: at 150 MHz, a divider of
about 8–10 gives a bus of about 1 MHz. Check the setup and hold times against
the 3.3 V tables of the W65C02S datasheet.

## Core 0

```c
for (;;) {
    uint32_t w = pio_sm_get_blocking(pio0, 0);
    if (w & 1) bus_write(w >> 9, (w >> 1) & 0xff);       // RAM, or $D0xx → chip_write
    else       pio_sm_put(pio0, 0, bus_read(w >> 1));     // RAM, or $D0xx → chip_read
    if (++cycles == 16667) { cycles = 0; chip_frame(); }  // FRAME, DELAY, SOUND, IRQ flags
    gpio_put(IRQB_PIN, !chip_irq_line());
}
```

`bus_read`, `bus_write`, `chip_frame` and `DRAW` are a C port of
`src/machine/pixel.ts`. 16667 cycles per frame is `CYCLES_PER_FRAME` from
`src/machine/chip.ts` (60 frames a second at 1 MHz).

## Things to watch

- **Only a W65C02S works.** The PIO stops the clock whenever core 0 is slow.
  Only the static WDC W65C02S keeps its state then; an NMOS 6502 or a Rockwell
  R65C02 loses it.
- **No bus conflicts:** at most one `/OE` may be low at any time, and GP0–7 may
  be outputs only while U4 is on in a read cycle.
- **Screen refresh:** 1 KB over I2C at 400 kHz takes about 25 ms (about 40
  fps). Run I2C at 1 MHz (many SSD1306 modules accept it) or send only the
  8-row pages that changed.
- **No 5 V anywhere:** the RP2350's GPIO pins are not 5 V tolerant. Do not
  connect anything to VBUS or VSYS.
- **Loading programs:** send the cc65 output over USB serial into `mem[]`
  (with the vectors at `$FFFA–$FFFF`), then pulse RESB.

## Parts list

Prices are rough estimates, not current quotes.

### Core electronics

| Qty | Part | Exact type / notes | Approx. price |
|---|---|---|---|
| 1 | Raspberry Pi Pico 2 | RP2350. The **Pico 2 H** has headers already soldered on. | $5–7 |
| 1 | 65C02 CPU | **WDC W65C02S6TPG-14** (40-pin DIP). Must be the static W65C02S. Buy from Mouser, DigiKey or WDC, not from marketplaces (often relabeled parts). | $9–12 |
| 3 | Bus buffer | **74HC245** (DIP-20). Works at 3.3 V and is fast enough for 1 MHz. A 74LVC245 is faster but mostly SMD. | $1 total |
| 1 | OLED display | **SSD1306, 0.96", 128×64, I2C**, 4-pin module. Most have I2C pull-ups on board. | $3–5 |
| 1 | Keypad | **4×4 membrane keypad** (8-pin ribbon). Relabel the keys 0–F, or use 16 tactile buttons. | $1–2 |
| 1 | Buzzer | **Passive** piezo buzzer. An active one cannot play tones from PWM. | $0.50 |

### Small parts

| Qty | Part | Used for |
|---|---|---|
| 6 | 10 kΩ resistor | Pull-ups on RDY, NMIB, BE, SOB, IRQB and RESB |
| 1 | 100 Ω resistor | In series with the buzzer |
| 4 | 100 nF ceramic capacitor | One beside each IC (CPU and 3 buffers), across VCC and GND |
| 1 | 10 µF capacitor | Bulk decoupling on the 3.3 V rail |
| 1 | Tactile button (optional) | Pico RUN pin to GND: reset the Pico without unplugging it |

### Building

| Qty | Part | Notes |
|---|---|---|
| 2 | 830-point breadboard | One for the CPU and buffers, one for the Pico and the peripherals |
| 1 | Solid-core jumper wire kit (22 AWG) | About 60 wires. Color-coded, pre-cut kits keep the bus readable. |
| 1 | Micro-USB cable | Power and program loading |
| — | DIP sockets: one 40-pin, three 20-pin (optional) | Only for a perfboard or PCB build |

### For debugging (strongly recommended)

| Qty | Part | Why |
|---|---|---|
| 1 | 8-channel USB logic analyzer (24 MHz) with **PulseView** | Shows PHI2, RWB, the `/OE` lines and the bus together: the quickest way to find timing and bus-conflict problems |

**Total:** about $35–45, plus about $10–15 for the logic analyzer.

**Power:** the Pico's 3V3 OUT pin (about 300 mA) supplies the CPU, the buffers
and the OLED. The whole build should draw well under 50 mA.
