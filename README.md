# Kodec

A darkroom in the browser for photos and type. Open a picture (or set some words), give it a film stock, a lens, a 2003 pocket camera or a print process, lay a photographic style on top, and save a PNG or JPEG. Type keeps its transparent background all the way to the PNG.

It runs entirely in the browser: open `index.html` from any static server. Nothing is uploaded.

## What's in it

- **Photographic styles**, as in the iPhone camera: a strip of live previews (Standard, Amber, Gold, Rose Gold, Neutral, Cool Rose, Vibrant, Natural, Luminous, Dramatic, Quiet, Cozy, Ethereal, Vintage, Muted B&W, Stark B&W), a Tone and Color pad, and Palette for how much of the style you get. A style sits on top of any look.
- **Looks** with live thumbnails of your own picture: Film, Y2K, Photo, Color, Print, Type and Glitch, plus your own saved looks (import and export as files).
- **Light**: exposure, contrast, highlights, shadows, whites, blacks, clarity and fade.
- **Color**: a white balance pad, vibrance, saturation, and color wheels for the shadows and highlights.
- **Film**: 14 stocks (Portrait 400, Gold 200, Vivid 100, Green 400, Tungsten 800T, Slide 64, Slide 50, Instant, Expired, Mono 400, Mono 100, Disposable, Sepia Print, CCD Sensor), grain and halation.
- **Lens**: sharpness and soft focus, color fringing, barrel and pincushion distortion, edge blur, vignette and bloom.
- **Digicam**: low resolution, JPEG blocks, CCD smear, sensor noise, oversharpening and an orange seven-segment date stamp.
- **Effects**: gradient maps, cross processing, light leaks, burn, iridescence, channel mixer, dust and scratches, paper fibre, stipple, halftone, dither and screen.
- **Type & shape**: ink spread and rough edges, scan drag, warps, four glitch slots and transparency.
- Hold **Original** (or `\`) to see the untouched picture, or split it with Compare.

## Files

`src/shaders.js` (the effects), `src/engine.js` (the passes), `src/params.js` (controls, styles, stocks and factory looks), `src/app.js` (the source, loop and preview), `src/rack.js` (the panels), `src/style.js` (the Style tab and thumbnails), `src/pads.js` (the pads and color wheels), `src/source.js` (the Source tab and type setter), `src/stamp.js` (the date stamp), `src/history.js`, `src/settings.js` and `src/export.js`.

Kodec began as the graphics side of [Atlas CRT](https://atlas-crt.nathanetes.com), which keeps the video, the timeline and the automation.
