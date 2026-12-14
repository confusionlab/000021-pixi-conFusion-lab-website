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

<!-- Google Fonts -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400..800;1,400..800&display=swap" rel="stylesheet">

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
    import('https://confusion-lab-graphics.vercel.app/${sceneName}.js').then(module => {
        console.log('Scene module loaded, initializing...');
        // All scenes now use the same init function name
        if (module.initPixiRiveScenes) {
            module.initPixiRiveScenes();
        } else {
            console.error('initPixiRiveScenes function not found in module');
        }
    }).catch(error => {
        console.error('Failed to load scene module:', error);
    });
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
