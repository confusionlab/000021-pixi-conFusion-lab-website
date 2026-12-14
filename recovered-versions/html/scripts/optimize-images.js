/*
 * Optimize images by generating WebP versions with conservative quality.
 * Explicitly optimizes known heavy files and also walks the public/ directory
 * to convert any remaining JPEG/JPG images to WebP if not present.
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function ensureWebp(inputPath, outputPath, { maxWidth, quality }) {
    if (!fs.existsSync(inputPath)) {
        console.warn(`[optimize-images] Missing input: ${inputPath}`);
        return;
    }
    const outDir = path.dirname(outputPath);
    if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
    }
    try {
        const image = sharp(inputPath);
        const meta = await image.metadata();
        const targetWidth = meta.width && maxWidth ? Math.min(meta.width, maxWidth) : meta.width;
        let pipeline = image;
        if (targetWidth && meta.width && targetWidth < meta.width) {
            pipeline = pipeline.resize({ width: targetWidth });
        }
        await pipeline.webp({ quality, effort: 6 }).toFile(outputPath);
        const inStats = fs.statSync(inputPath);
        const outStats = fs.statSync(outputPath);
        console.log(`[optimize-images] ${path.basename(inputPath)}: ${(inStats.size/1024/1024).toFixed(2)}MB -> ${(outStats.size/1024/1024).toFixed(2)}MB`);
    } catch (err) {
        console.error(`[optimize-images] Failed to optimize ${inputPath}:`, err);
    }
}

function walk(dir) {
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...walk(full));
        } else {
            results.push(full);
        }
    }
    return results;
}

async function main() {
    const publicDir = path.join(__dirname, '..', 'public');

    // Known heavy files with tailored limits
    await ensureWebp(
        path.join(publicDir, 'paper_texture.jpg'),
        path.join(publicDir, 'paper_texture.webp'),
        { maxWidth: 2560, quality: 75 }
    );
    await ensureWebp(
        path.join(publicDir, 'Seamless_01_CompBW.jpeg'),
        path.join(publicDir, 'Seamless_01_CompBW.webp'),
        { maxWidth: 1024, quality: 75 }
    );

    // Convert any remaining JPEG/JPG files
    const files = walk(publicDir);
    for (const file of files) {
        const ext = path.extname(file).toLowerCase();
        if (ext === '.jpg' || ext === '.jpeg') {
            const out = file.replace(/\.(jpg|jpeg)$/i, '.webp');
            if (!fs.existsSync(out)) {
                await ensureWebp(file, out, { maxWidth: 2048, quality: 75 });
            }
        }
    }
}

main();


