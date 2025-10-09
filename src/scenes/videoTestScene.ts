import { mountPixiRive } from '../pipeline/engine';
import type { Engine } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';
import { createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import * as PIXI from 'pixi.js';
import { createVideoSprite, type VideoSpriteInstance } from '../pixiGraphicComponents/videoSprite';

declare const __DEV__: boolean;

/**
 * Video Test Scene
 * Demonstrates how to integrate video into the rendering pipeline using the videoSprite component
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
    // Create video sprite using the reusable component
    const video = createVideoSprite({
        videoPath: 'video/animation.mp4',
        x: centerX,
        y: centerY,
        fitWidth: app.renderer.width,
        fitHeight: app.renderer.height,
        fitMode: 'cover', // Fill entire area (vs 'contain' which fits within bounds)
        scale: 1,
        centerAnchor: true,
        loop: true,
        muted: true,
        autoplay: true,
        tag: 'main', // Flows through rtMainPixi -> pipeline
        onLoaded: (videoEl) => {
            console.log('🎥 Video ready:', videoEl.videoWidth, 'x', videoEl.videoHeight);
        },
        onError: (error) => {
            console.error('🎥 Video failed to load:', error);
        }
    });
    
    // Add video sprite to container
    container.addChild(video.sprite);
    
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
            letterSpacing: 0,
            lineJoin: 'round',
            miterLimit: 2,
        });
        label.resolution = Math.max(2, (window.devicePixelRatio || 1) * 2);
        label.x = Math.round(90);
        label.y = Math.round(20);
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
    const playPauseButton = createButton('Pause Video', 0, () => {
        if (video.isPlaying()) {
            video.pause();
            const label = playPauseButton.children[1] as PIXI.Text;
            label.text = 'Play Video';
        } else {
            video.play();
            const label = playPauseButton.children[1] as PIXI.Text;
            label.text = 'Pause Video';
        }
    });
    
    // Show/Hide button
    const toggleButton = createButton('Hide Video', 50, () => {
        if (video.isVisible()) {
            video.hide();
            const label = toggleButton.children[1] as PIXI.Text;
            label.text = 'Show Video';
        } else {
            video.show();
            const label = toggleButton.children[1] as PIXI.Text;
            label.text = 'Hide Video';
        }
    });
    
    // Unmute button
    const unmuteButton = createButton('Unmute Audio', 100, () => {
        if (video.isMuted()) {
            video.unmute();
            const label = unmuteButton.children[1] as PIXI.Text;
            label.text = 'Mute Audio';
        } else {
            video.mute();
            const label = unmuteButton.children[1] as PIXI.Text;
            label.text = 'Unmute Audio';
        }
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
        letterSpacing: 0,
        lineJoin: 'round',
        miterLimit: 2,
    });
    infoText.resolution = Math.max(2, (window.devicePixelRatio || 1) * 2);
    infoText.x = Math.round(app.renderer.width - 20);
    infoText.y = Math.round(20);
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

