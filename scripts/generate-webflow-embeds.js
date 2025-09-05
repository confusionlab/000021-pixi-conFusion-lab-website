#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const glob = require('glob');

/**
 * Generates Webflow HTML embeds for all scene files
 * Usage: node scripts/generate-webflow-embeds.js
 */

const SCENES_DIR = path.join(__dirname, '../src/scenes');
const EMBEDS_DIR = path.join(__dirname, '../webflow-embeds');

// Ensure embeds directory exists
if (!fs.existsSync(EMBEDS_DIR)) {
    fs.mkdirSync(EMBEDS_DIR, { recursive: true });
}

// Find all scene files (exclude template files)
const sceneFiles = glob.sync(path.join(SCENES_DIR, '*.ts')).filter(file => {
    const fileName = path.basename(file, '.ts');
    return !fileName.includes('template');
});

console.log(`Found ${sceneFiles.length} scene files:`);

sceneFiles.forEach(sceneFile => {
    const sceneName = path.basename(sceneFile, '.ts');
    const embedFileName = `${sceneName}-embed.html`;
    const embedPath = path.join(EMBEDS_DIR, embedFileName);
    
    // Convert camelCase to kebab-case for display name
    const displayName = sceneName.replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, '');
    
    // Generate the embed HTML
    const embedContent = `<!-- Webflow HTML Embed for ${sceneName} Scene -->
<!-- Add this code to a Webflow HTML Embed element -->

<!-- Container for the Pixi.js scene -->
<div 
    id="${displayName}-container" 
    data-pixi-rive
    style="width: 100%; height: 100vh; position: relative; overflow: hidden;"
>
    <!-- The Pixi.js canvas will be automatically inserted here -->
</div>

<!-- Load the scene script -->
<script type="module">
    // Load the ${sceneName} module
    import('https://confusion-lab-graphics.vercel.app/${sceneName}.js').then(module => {
        // Initialize the scene
        if (window.pixiRiveScene && window.pixiRiveScene.initPixiRiveScenes) {
            window.pixiRiveScene.initPixiRiveScenes();
        }
    }).catch(error => {
        console.error('Failed to load ${sceneName}:', error);
    });
</script>

<!-- Fallback for non-module browsers -->
<script nomodule>
    console.warn('This browser does not support ES modules. Please use a modern browser.');
</script>`;

    // Write the embed file
    fs.writeFileSync(embedPath, embedContent);
    console.log(`✓ Generated: ${embedFileName}`);
});

console.log(`\nGenerated ${sceneFiles.length} Webflow embed files in: ${EMBEDS_DIR}`);
console.log('\nTo use these embeds in Webflow:');
console.log('1. Copy the content from any *-embed.html file');
console.log('2. Add an HTML Embed element to your Webflow page');
console.log('3. Paste the copied content into the embed element');
console.log('4. Make sure your built JS files are accessible from your Webflow site');
