# Kodec

A darkroom in the browser for photos and type. Open a picture (or set some words), give it a film stock, a lens, a 2003 pocket camera or a print process, lay a photographic style on top, and save a PNG or JPEG. Type keeps its transparent background all the way to the PNG.

It runs entirely in the browser: open `index.html` from any static server. Nothing is uploaded.

## What's in it

- **Photographic styles**, as in the iPhone camera: a strip of live previews (Standard, Amber, Gold, Rose Gold, Neutral, Cool Rose, Vibrant, Natural, Luminous, Dramatic, Quiet, Cozy, Ethereal, Vintage, Muted B&W, Stark B&W), a Tone and Color pad, and Palette for how much of the style you get. A style sits on top of any look.
- **Looks** with live thumbnails of your own picture: Film, Y2K, Photo, Color, Print, Type and Glitch, plus your own saved looks (import and export as files).
- **Nathan's presets**: looks Nathan made public, in their own tab once there is one. The list comes from nathanetes.com. Without internet Kodec shows the last list it saw.
- **Light**: exposure, contrast, highlights, shadows, whites, blacks, clarity and fade.
- **Color**: a white balance pad, vibrance, saturation, and color wheels for the shadows and highlights.
- **Film**: 14 stocks (Portrait 400, Gold 200, Vivid 100, Green 400, Tungsten 800T, Slide 64, Slide 50, Instant, Expired, Mono 400, Mono 100, Disposable, Sepia Print, CCD Sensor), grain and halation.
- **Lens**: sharpness and soft focus, color fringing, barrel and pincushion distortion, edge blur, vignette and bloom.
- **Digicam**: low resolution, JPEG blocks, CCD smear, sensor noise, oversharpening and an orange seven-segment date stamp.
- **Effects**: gradient maps, cross processing, light leaks, burn, iridescence, channel mixer, dust and scratches, paper fibre, stipple, halftone, dither and screen.
- **Type & shape**: ink spread and rough edges, scan drag, warps, four glitch slots and transparency.
- **An effects browser and an effect chain.** Every effect is listed on the left with a live preview of your own picture. Drag one into the chain on the right, drop it on the picture, or double-click it. Each card in the chain holds that effect's controls, a switch and a way to take it out. Search finds an effect by its name or by any control in it.
- **Three looks** in Settings: Metal, and a plain Light and Dark.
- Hold **Original** (or `\`) to see the untouched picture, or split it with Compare.

## Files

`src/shaders.js` (the effects), `src/engine.js` (the passes), `src/params.js` (controls, styles, stocks and factory looks), `src/app.js` (the source, loop and preview), `src/effects.js` (the effects in the browser and the controls each one brings), `src/rack.js` (the browser, the chain and the dials), `src/style.js` (the Style tab and thumbnails), `src/public-looks.js` (Nathan's presets, and the Make public button that only Nathan sees), `src/pads.js` (the pads and color wheels), `src/source.js` (the Source tab and type setter), `src/stamp.js` (the date stamp), `src/history.js`, `src/settings.js`, `src/export.js`, `src/metal.css`, `src/kodec.css` and `src/finish.css` (the metal look), and `src/plain.css` (Light and Dark).

## The Mac app

`mac/` turns the website's own files into an app for Macs with Apple silicon, on macOS 13 or newer. It works without the internet.

To make the app, install Node 22 or newer and run this on a Mac:

```bash
cd mac && npm install && npm run make
```

`Kodec-mac.zip` lands in `mac/out`. Run it again after changing the website, so the app catches up. `npm start` opens it without packaging.

The app isn't registered with Apple, so a Mac warns about it the first time. Try to open it once, then choose **Open Anyway** in System Settings, Privacy & Security.

Looks you saved on the website stay there. Export them on the website and import them in the app to bring them over.

## Credits

The interface is set in Space Mono, and VT323 is one of the type faces. Both are served from the site, with their licenses in `docs/licenses`.

Kodec began as the graphics side of [Atlas CRT](https://atlas-crt.nathanetes.com), which keeps the video, the timeline and the automation.

The shutter on the opening screen is drawn by Nathan Etes (`media/metal/kodec-shutter.png`).
