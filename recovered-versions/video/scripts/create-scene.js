#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

/**
 * Creates a new scene file from the template
 * Usage: node scripts/create-scene.js <sceneName>
 * Example: node scripts/create-scene.js aboutScene
 */

const sceneName = process.argv[2];

if (!sceneName) {
    console.error('Usage: node scripts/create-scene.js <sceneName>');
    console.error('Example: node scripts/create-scene.js aboutScene');
    process.exit(1);
}

// Validate scene name (should be camelCase)
if (!/^[a-z][a-zA-Z0-9]*$/.test(sceneName)) {
    console.error('Scene name must be camelCase (e.g., aboutScene, contactScene)');
    process.exit(1);
}

const SCENES_DIR = path.join(__dirname, '../src/scenes');
const TEMPLATE_FILE = path.join(SCENES_DIR, 'scene-template.ts');
const NEW_SCENE_FILE = path.join(SCENES_DIR, `${sceneName}.ts`);

// Check if template exists
if (!fs.existsSync(TEMPLATE_FILE)) {
    console.error(`Template file not found: ${TEMPLATE_FILE}`);
    process.exit(1);
}

// Check if scene already exists
if (fs.existsSync(NEW_SCENE_FILE)) {
    console.error(`Scene already exists: ${NEW_SCENE_FILE}`);
    process.exit(1);
}

// Read template
const templateContent = fs.readFileSync(TEMPLATE_FILE, 'utf8');

// Replace placeholder comments with scene-specific content
const sceneContent = templateContent
    .replace(/Scene-specific configuration/g, `${sceneName} Scene Configuration`)
    .replace(/console\.log\('Scene initialized'\);/g, `console.log('${sceneName} initialized');`)
    .replace(/console\.log\('Scene destroyed'\);/g, `console.log('${sceneName} destroyed');`);

// Write new scene file
fs.writeFileSync(NEW_SCENE_FILE, sceneContent);

console.log(`✓ Created new scene: ${sceneName}.ts`);
console.log(`  Location: ${NEW_SCENE_FILE}`);
console.log('');
console.log('Next steps:');
console.log('1. Customize the scene configuration in the SCENE_CONFIG object');
console.log('2. Build the project: npm run build');
console.log('3. Generate Webflow embeds: npm run generate:embeds');
console.log('4. Use the generated embed in Webflow');

