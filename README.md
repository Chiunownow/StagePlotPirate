# StagePlotPirate

> Create stage plots in draw.io using StagePlotPro assets

[English](README.md) | [简体中文](README_CN.md)

![example](src/screenshot.png)

StagePlotPro was a highly regarded tool among stage engineers and live band performance teams, celebrated for its simplicity and efficiency. Unfortunately, its creator, [Albert Francis, may have passed away](https://www.reddit.com/r/livesound/comments/1700war/is_stageplotpro_dead/) (may he rest in peace), and the official purchase channels have been discontinued, making this excellent software inaccessible.

To preserve its vital role in live performance work, we have ported the original software's image assets to draw.io. This modern solution allows users to create professional stage plots while honoring and extending the legacy of StagePlotPro.

---

## StagePlotPirate (Standalone Editor)

This repository also includes a lightweight, mobile-friendly stage plot editor. It needs no draw.io, account, backend, or API key. The library contains 361 orientation-deduplicated illustrations from the original project, including distinct acoustic/electric guitars and equipment models. The interface is available in English and Simplified Chinese; projects remain compact JSON and export as self-contained SVG files.

```sh
npm run dev
```

Open [http://localhost:4173](http://localhost:4173). Click equipment to select it, drag to move it, or drag empty space to marquee-select multiple objects. Drag assets from the library onto the canvas to place them. Add text boxes from the toolbar, then format text, text/background/border colors, font size, bold, italic, strikethrough, and underline in the inspector. Equipment names stay in English in the layer list, and Chinese search terms find matching library assets. Stage width and depth change the actual drawing area proportionally and constrain object placement. Use compact corner handles to resize and the rotation handle to rotate; multi-selection has shared resize/rotation handles. Group selected objects with Ctrl/⌘+G, ungroup with Ctrl/⌘+Shift+G, and save reusable groups in the Layers panel. Use Ctrl/⌘+[ or ] to move selected objects one layer, or add Shift to send them to the back/front. Pan temporarily with Space-drag or the middle mouse button, and use two fingers to pan/zoom on touchscreens. Mobile uses fixed navigation between the canvas, library/layers, and properties/AI. The Export menu downloads SVG, high-resolution PNG, and JSON, or opens the browser print dialog to save as PDF. JSON projects can also be imported. If the default port is busy, run `PORT=4174 npm run dev`.

The 361 commonly used illustrations are simplified, smooth multi-tone vector paths redrawn from the source PNG artwork; the editor and exports no longer reference PNG equipment images. The generated SVG paths total about 1.4 MB, less than the source PNGs used for the catalog. To regenerate the artwork, install Python 3.12 OpenCV (`python3.12 -m pip install opencv-python-headless`) and run `python3.12 scripts/generate-assets.py`.

### AI Agent integration

Copy the Agent prompt from the editor's AI Assistant panel and give your stage requirements to the AI tool of your choice. Paste its JSON response into the panel to apply it. The editor does not connect to a model service or send project data. See the [Agent JSON schema](app/agent-schema.json) for the item types, supported actions, and coordinate system. Run the model and validation tests with `npm test`.

### Editor features

- 361 orientation-deduplicated SVG illustrations of instruments, stage equipment, and audio gear based on the original project's top-view art.
- Editable stage name and proportional dimensions, marquee selection, multi-item drag/delete, and item resize/rotation.
- Shared multi-selection resize/rotation, persistent groups, reusable saved groups, and quick layer-order shortcuts.
- English object names with Chinese asset-search synonyms, regardless of the interface language.
- Formatted text boxes with editable text/background/border colors, font size, and text decorations.
- Equipment drawings without stage labels or color tags, with a layer list for navigating crowded plots.
- Toggleable canvas grid and English/Simplified Chinese interface.
- Drag-and-drop placement, zoom/pan, arrow-key nudging, Ctrl/⌘+D duplicate, Delete, and undo/redo shortcuts that leave native text-editing shortcuts alone.
- Automatic local saving, undo/redo, and JSON project import/export.
- Mobile-friendly canvas, fixed bottom navigation, equipment/property/AI drawers, and touch placement/dragging.
- SVG, 2400 × 1560 PNG, and print-to-PDF export.

## draw.io Libraries

## How to Use

### Method 1: Import Template and Libraries (Web Version)
> Note: This method will replace the default templates in draw.io.
1. Open [this link](https://app.diagrams.net/#_CONFIG_NY1LCsMwDERP460X6SLrfsg60BOorhoL/AmWTHL8jguFYZ4GIY2bb26ajPOeyHiRxIjucoVHs11/4wI1OvwmFvurK7dQi3ExH2rG7h6ll3pACE+jjddUbZWGl+OUPwpEpvdgJimAtgD/N6s/cxrV8+ML) 
2. Select the "StagePlotExample" template to create a new drawing.

### Method 2: Import Libraries Only (Web Version)
1. Open [this link](https://app.diagrams.net/?clibs=Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FAcoustic%20Guitar%20Players.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FArrows%20and%20Markers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FAudio%20Devices.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FAudio%20and%20Video%20Connectors.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FBass%20Equipment.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FChoir%20and%20Risers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FDJ%20Equipment.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FDrum%20Kit.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FEffects%20Pedals.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FElectric%20Guitar%20Equipment.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FFormatting%20Icons.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FGuitar%20Stands.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FKeyboards.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FLetters%20and%20Characters.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FMicrophone%20Stands.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FMicrophones.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FMusic%20Stands.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FNumbers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPercussion%20Instruments.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPerformer%20Figures.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPianos%20and%20Organs.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPlucked%20Strings.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPower%20Symbols.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSaxophones.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSeating.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSinger%20Figures.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSpeakers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FStage%20Gear%20and%20Rigging.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FStage%20Monitors.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FStage%20Setups.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FString%20Instruments.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSynthesizers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FTables%20and%20Stage%20Items.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FWind%20Instruments.xml)
2. Each library appears separately under a clear, title-case English name. Asset titles and orientation labels are English-only and use common live-production terms.
3. If the libraries do not load automatically, open the desired category XML files individually as described in Method 3.

### Method 3: Manually Import Libraries (Web Version)
> Note: Library assets are hosted in this repository.
1. See the [library index](scratchpad/README.md) and choose the XML file for the category you need.
2. Open the Raw link for the desired XML library.
3. In draw.io, navigate to **File - Open Library - URL**, paste the link, and open it.

### Method 4: Import Local Library XML (Web and Desktop Versions)
> Note: Library assets are hosted in this repository.
1. Download the repository ZIP file from [this link](https://github.com/Chiunownow/StagePlotPirate/archive/refs/heads/main.zip) and extract it.
2. In draw.io, navigate to **File - Open Library - Device**, and import the fine-grained library XML files you need from `scratchpad`. The index lists descriptions and item counts.
3. Once imported, you can delete the downloaded files from your local storage.

---

![StagePlotLite](src/stageplotlite.png)

Also you can try [StagePlotLite](https://www.processon.com/view/link/6761e0c85e3c90729eb487dc?cid=6761d3a9f08dd01c527936ff) on ProcessOn
