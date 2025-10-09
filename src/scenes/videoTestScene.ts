import { mountPixiRive } from '../pipeline/engine';
import type { Engine } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';
import { createTaggedGraphics, createTaggedContainer, createTaggedSprite, type SceneContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import * as PIXI from 'pixi.js';
import { getAssetUrl } from '../pipeline/assetUrl';

declare const __DEV__: boolean;

/**
 * Video Test Scene
 * Demonstrates how to integrate video into the rendering pipeline
 * - Video sprite tagged as "main" flows through rtMainPixi -> pipeline
 * - Simple play/pause control
 * - Show/hide functionality
 */
function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating video test scene');
    const container = createTaggedContainer('video-test-scene');
    
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== VIDEO SETUP =====
    // Using local animation.mp4 file from public folder
    const videoUrl = getAssetUrl('video/animation.mp4');
    
    let videoSprite: PIXI.Sprite | null = null;
    let videoElement: HTMLVideoElement | null = null;
    
    // Create video element
    const video = document.createElement('video');
    video.src = videoUrl;
    video.crossOrigin = 'anonymous';
    video.loop = true;
    video.muted = true; // Start muted for autoplay
    video.playsInline = true;
    
    // Wait for video to load
    video.addEventListener('loadeddata', () => {
        console.log('🎥 Video loaded:', video.videoWidth, 'x', video.videoHeight);
        
        // Create texture from video
        const videoTexture = PIXI.Texture.from(video);
        
        // Create sprite and tag it as "main" so it flows through rtMainPixi
        videoSprite = createTaggedSprite('main', videoTexture);
        
        // Center the video
        videoSprite.anchor.set(0.5);
        videoSprite.x = centerX;
        videoSprite.y = centerY;
        
        // Scale to fit nicely (adjust as needed)
        const scale = Math.min(app.renderer.width / video.videoWidth, app.renderer.height / video.videoHeight) * 0.6;
        videoSprite.scale.set(scale);
        
        container.addChild(videoSprite);
        
        // Store reference for controls
        videoElement = video;
        
        // Auto-play
        video.play().catch(err => {
            console.warn('Autoplay failed:', err);
        });
    });
    
    video.load();
    
    // ===== CONTROL PANEL =====
    // Simple text-based controls for demo purposes
    const controlsContainer = createTaggedContainer('overlay');
    controlsContainer.y = 20;
    controlsContainer.x = 20;
    
    const createButton = (text: string, y: number, onClick: () => void): PIXI.Container => {
        const button = new PIXI.Container();
        button.y = y;
        button.interactive = true;
        button.cursor = 'pointer';
        
        const bg = new PIXI.Graphics();
        bg.beginFill(0x333333, 0.8);
        bg.drawRoundedRect(0, 0, 180, 40, 8);
        bg.endFill();
        button.addChild(bg);
        
        const label = new PIXI.Text(text, {
            fontFamily: 'Arial',
            fontSize: 16,
            fill: 0xffffff,
        });
        label.x = 90;
        label.y = 20;
        label.anchor.set(0.5);
        button.addChild(label);
        
        // Hover effects
        button.on('pointerover', () => {
            bg.clear();
            bg.beginFill(0x555555, 0.9);
            bg.drawRoundedRect(0, 0, 180, 40, 8);
            bg.endFill();
        });
        
        button.on('pointerout', () => {
            bg.clear();
            bg.beginFill(0x333333, 0.8);
            bg.drawRoundedRect(0, 0, 180, 40, 8);
            bg.endFill();
        });
        
        button.on('pointerdown', onClick);
        
        return button;
    };
    
    // Play/Pause button
    let isPlaying = true;
    const playPauseButton = createButton('Pause Video', 0, () => {
        if (!videoElement) return;
        
        if (isPlaying) {
            videoElement.pause();
            const label = playPauseButton.children[1] as PIXI.Text;
            label.text = 'Play Video';
        } else {
            videoElement.play();
            const label = playPauseButton.children[1] as PIXI.Text;
            label.text = 'Pause Video';
        }
        isPlaying = !isPlaying;
    });
    
    // Show/Hide button
    let isVisible = true;
    const toggleButton = createButton('Hide Video', 50, () => {
        if (!videoSprite) return;
        
        isVisible = !isVisible;
        videoSprite.visible = isVisible;
        
        const label = toggleButton.children[1] as PIXI.Text;
        label.text = isVisible ? 'Hide Video' : 'Show Video';
    });
    
    // Unmute button
    const unmuteButton = createButton('Unmute Audio', 100, () => {
        if (!videoElement) return;
        
        videoElement.muted = !videoElement.muted;
        const label = unmuteButton.children[1] as PIXI.Text;
        label.text = videoElement.muted ? 'Unmute Audio' : 'Mute Audio';
    });
    
    controlsContainer.addChild(playPauseButton);
    controlsContainer.addChild(toggleButton);
    controlsContainer.addChild(unmuteButton);
    container.addChild(controlsContainer);
    
    // ===== INFO TEXT =====
    const infoContainer = createTaggedContainer('overlay');
    const infoText = new PIXI.Text('Video Test Scene\nVideo flows through rtMainPixi → pipeline', {
        fontFamily: 'Arial',
        fontSize: 14,
        fill: 0xffffff,
        align: 'right',
    });
    infoText.x = app.renderer.width - 20;
    infoText.y = 20;
    infoText.anchor.set(1, 0);
    infoContainer.addChild(infoText);
    container.addChild(infoContainer);
    
    return container;
}

// Scene configuration
const sceneConfig: Partial<SceneConfig> = {
    ...DEFAULT_SCENE_CONFIG,
    // Disable Rive for this test scene
    enableRive: false,
    usePixi: true,
    // Use a simple background
    backgroundColor: 0x1a1a1a,
    // Adjust pipeline parameters as needed
    blobBlurRadius: 25,
    blobMatteThreshold: 0.3,
    wobbleStrengthPx: 8,
    createScenePixiContainer: createScene,
};

// Development auto-run
if (__DEV__) {
    console.log('🚀 Development mode detected - auto-mounting video test scene');
    const container = document.getElementById('canvas-container');
    if (container) {
        mountPixiRive(container, undefined, sceneConfig);
    } else {
        console.error('❌ Could not find #canvas-container element');
    }
}

export { createScene, sceneConfig };

