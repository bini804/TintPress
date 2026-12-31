# TintPress

![Engine](https://img.shields.io/badge/JavaScript-Browser-126459) · [Run from a terminal](#run-from-a-terminal) · [Animated walkthrough](#local-walkthrough)

Designers creating small web graphics can compare colour limits, inspect dithering artefacts and export a real indexed PNG that fits a byte budget.

![Sunset illustration with an original and eight-colour split view, palette swatches and a 229.1 KiB output size](./preview.png)

**Run locally** with Python 3.10+ from this folder.

```sh
python -m http.server 8063 --bind 127.0.0.1
```

Open [Palette studio](http://127.0.0.1:8063/). The local server lets the browser load the worker. Press Ctrl+C to stop. All processing stays in the browser.

## Try the size trade-off

1. The built-in 900 × 520 sunset is drawn by the app. Drag the comparison slider across the sky. Toggle dithering and rebuild to compare banding.
2. With dithering enabled, enter **130 KiB** and choose Compare sizes. In the reference run the four-colour PNG used 114.9 KiB. Its RGB error was 23.38 compared with 42.31 for two colours. Eight colours required 229.1 KiB. Browser rasterization can change the exact error.
3. Save the chosen PNG and its GIMP palette. Set the budget to 1 KiB to see an infeasible result. The app reports the smallest whole KiB budget it can use.
4. Import a local PNG, JPEG or WebP to repeat the experiment with your own image.

## Architecture

The UI transfers RGBA bytes to a worker. It composites transparency over white, accumulates a five-bit-per-channel histogram, splits boxes along the widest channel at a weighted median, and refines the palette with three weighted centroid passes. A nearest-colour mapping optionally distributes quantization error to four neighbouring pixels using Floyd–Steinberg weights.

The encoder packs 1, 2 or 4 bits per pixel into scanlines, writes an indexed colour table, emits stored DEFLATE blocks inside a zlib stream, and calculates chunk checksums. The browser decodes the result for the preview. The optimizer compares complete PNG sizes for 2, 4, 8 and 16 maximum colours. It minimizes RGB root-mean-square error within the limit, using file size as a tie breaker. Changing the settings discards stale output.

## Verification and limits

Run `node --test test.cjs` on Node 20+. The tests include an independent zlib inflate and pixel-index comparison with odd row widths and multiple blocks, an infeasible budget, alpha compositing, malformed dimensions and deterministic diffusion.

The size percentage compares against uncompressed 24-bit RGB. Stored blocks keep the encoder simple but can produce larger files than a previously compressed input. Both 8 and 16 colours need four bits per pixel. Error is calculated per RGB channel and does not measure human perception. The app scales the decoded image to fit 1200 × 1000 and discards transparency, animation and embedded metadata. Input files are capped at 12 MiB. Very large images may still exhaust browser memory during initial decoding. Use trusted images.

## Local walkthrough

![Animated walkthrough of TintPress showing indexed png with synthetic data](./tour.gif)

[Open the second screenshot](./example.png)

### Run from a terminal

Use Git and Python 3.10 or newer. Python serves the static files on your computer. The calculations run in your browser. On Windows you can replace `python` with `py`.

```sh
git clone https://github.com/bini804/TintPress.git
cd TintPress
python -m http.server 8180 --bind 127.0.0.1
```

Visit [localhost on port 8180](http://127.0.0.1:8180/). Stop the server with Ctrl+C. With Node.js 20 or newer, run the tests from the same folder.

```sh
node --test test.cjs
```

### Architecture

```mermaid
flowchart LR
    A["Source pixels"] --> B["Worker quantization"]
    B --> C["Indexed PNG"]
```

