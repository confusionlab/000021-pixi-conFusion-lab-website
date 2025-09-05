# Webflow HTML Embeds for Pixi.js Scenes

This directory contains HTML embed code that can be used in Webflow to display Pixi.js scenes.

## Files

- `homeScene-embed.html` - Embed code for the home scene
- `scene-template.html` - Template for creating new scene embeds
- `README.md` - This documentation file

## How to Use

### 1. Build Your Scenes
First, make sure your scenes are built:
```bash
npm run build
```

This will create JavaScript bundles in the `dist/` directory (e.g., `homeScene.js`).

### 2. Host Your Built Files
Upload the built JavaScript files to your web server or CDN. The embeds expect the JS files to be accessible at the same domain or a CORS-enabled external URL.

### 3. Add to Webflow
1. Open your Webflow project
2. Add an **HTML Embed** element to your page
3. Copy the content from the appropriate `*-embed.html` file
4. Paste it into the HTML Embed element
5. Publish your site

### 4. Customize the Container
You can modify the container styling by changing the `style` attribute in the embed code:

```html
<div 
    id="home-scene-container" 
    data-pixi-rive
    style="width: 100%; height: 100vh; position: relative; overflow: hidden;"
>
```

Common modifications:
- Change `height: 100vh` to a specific height like `height: 500px`
- Add margins: `margin: 20px 0;`
- Change positioning: `position: relative;` or `position: absolute;`

## Creating New Scene Embeds

### Method 1: Use the Generator Script
```bash
node scripts/generate-webflow-embeds.js
```

This will automatically generate embed files for all scenes in `src/scenes/`.

### Method 2: Use the Template
1. Copy `scene-template.html`
2. Replace `{SCENE_NAME}` with your scene name (e.g., `aboutScene`)
3. Replace `{SCENE_DISPLAY_NAME}` with a human-readable name (e.g., `about-scene`)
4. Save as `{sceneName}-embed.html`

## Scene Requirements

Each scene file should:
1. Be located in `src/scenes/`
2. Export an `initPixiRiveScenes` function
3. Use the `data-pixi-rive` attribute system
4. Be compatible with the `mountPixiRive` function

## Troubleshooting

### Scene Not Loading
- Check browser console for errors
- Verify the JS file path is correct
- Ensure the JS file is accessible (no CORS issues)
- Make sure the scene file exports the required functions

### Performance Issues
- Consider reducing the container height if not full-screen
- Check if multiple scenes are running simultaneously
- Monitor browser performance tools

### Browser Compatibility
- Requires ES module support (modern browsers)
- Fallback message shown for older browsers
- Test in your target browsers

## Example Usage in Webflow

```html
<!-- This is what gets pasted into Webflow HTML Embed -->
<div 
    id="home-scene-container" 
    data-pixi-rive
    style="width: 100%; height: 100vh; position: relative; overflow: hidden;"
>
    <!-- The Pixi.js canvas will be automatically inserted here -->
</div>

<script type="module">
    import('./homeScene.js').then(module => {
        if (window.pixiRiveScene && window.pixiRiveScene.initPixiRiveScenes) {
            window.pixiRiveScene.initPixiRiveScenes();
        }
    }).catch(error => {
        console.error('Failed to load homeScene:', error);
    });
</script>
```

