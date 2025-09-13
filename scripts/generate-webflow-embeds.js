#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const glob = require('glob');

/**
 * Generates Webflow HTML embeds for all scene files
 * Usage: node scripts/generate-webflow-embeds.js
 */

const SCENES_DIR = path.join(__dirname, '../src/scenes');
const EMBEDS_DIR = path.join(__dirname, '../dist');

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
<script type="module" src="https://confusion-lab-graphics.vercel.app/${sceneName}.js"></script>
<script>
    console.log('Embed script starting...');
    
    // Wait for the module to load
    setTimeout(() => {
        console.log('Checking for pixiRiveScene:', window.pixiRiveScene);
        
        if (window.pixiRiveScene && window.pixiRiveScene.initPixiRiveScenes) {
            console.log('Initializing scenes...');
            window.pixiRiveScene.initPixiRiveScenes();
        } else {
            console.error('pixiRiveScene not found or initPixiRiveScenes method missing');
        }
    }, 1000);
</script>`;

    // Write the embed file
    fs.writeFileSync(embedPath, embedContent);
    console.log(`✓ Generated: ${embedFileName}`);
});

console.log(`\nGenerated ${sceneFiles.length} Webflow embed files in: ${EMBEDS_DIR}`);
console.log('\nTo use these embeds in Webflow:');
console.log('1. Copy the content from any *-embed.html file in the dist folder');
console.log('2. Add an HTML Embed element to your Webflow page');
console.log('3. Paste the copied content into the embed element');
console.log('4. The JS files are automatically deployed to your CDN');
