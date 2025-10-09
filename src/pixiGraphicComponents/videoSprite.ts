import * as PIXI from 'pixi.js';
import { createTaggedSprite } from '../rt/rtPixiGraphic';
import { getAssetUrl } from '../pipeline/assetUrl';

export interface VideoSpriteConfig {
    /** Video file path (relative to public folder) or full URL */
    videoPath: string;
    /** Position X in pixels */
    x?: number;
    /** Position Y in pixels */
    y?: number;
    /** Scale factor (1.0 = original size) */
    scale?: number;
    /** Whether to center the anchor (default: true) */
    centerAnchor?: boolean;
    /** Whether to loop the video (default: true) */
    loop?: boolean;
    /** Whether to start muted (default: true for autoplay compatibility) */
    muted?: boolean;
    /** Whether to autoplay (default: true) */
    autoplay?: boolean;
    /** Tag for render texture routing (default: 'main') */
    tag?: 'main' | 'shading' | 'blurMap' | 'overlay';
    /** Optional: fit video to specific dimensions while maintaining aspect ratio */
    fitWidth?: number;
    fitHeight?: number;
    /** Fit mode: 'contain' = fit within bounds, 'cover' = fill entire area (default: 'contain') */
    fitMode?: 'contain' | 'cover';
    /** Optional: callback when video is loaded and ready */
    onLoaded?: (video: HTMLVideoElement) => void;
    /** Optional: callback when video fails to load */
    onError?: (error: Error) => void;
}

export interface VideoSpriteInstance {
    /** The PIXI sprite containing the video texture */
    sprite: PIXI.Sprite;
    /** The underlying HTML video element for direct control */
    videoElement: HTMLVideoElement;
    /** Play the video */
    play: () => Promise<void>;
    /** Pause the video */
    pause: () => void;
    /** Stop the video (pause + reset to start) */
    stop: () => void;
    /** Show the video sprite */
    show: () => void;
    /** Hide the video sprite */
    hide: () => void;
    /** Check if video is currently playing */
    isPlaying: () => boolean;
    /** Check if video is visible */
    isVisible: () => boolean;
    /** Mute the video */
    mute: () => void;
    /** Unmute the video */
    unmute: () => void;
    /** Check if video is muted */
    isMuted: () => boolean;
    /** Get current playback time in seconds */
    getCurrentTime: () => number;
    /** Set playback time in seconds */
    setCurrentTime: (time: number) => void;
    /** Get video duration in seconds */
    getDuration: () => number;
    /** Set playback speed (1.0 = normal, 0.5 = half speed, 2.0 = double speed) */
    setPlaybackSpeed: (speed: number) => void;
    /** Clean up resources */
    destroy: () => void;
}

/**
 * Creates a video sprite that can be easily controlled and integrated into the rendering pipeline.
 * The video is automatically loaded and can be tagged for specific render layers.
 * 
 * @example
 * ```typescript
 * const video = createVideoSprite({
 *     videoPath: 'video/animation.mp4',
 *     x: centerX,
 *     y: centerY,
 *     scale: 0.8,
 *     tag: 'main',
 *     onLoaded: (videoEl) => console.log('Video loaded!', videoEl.videoWidth, 'x', videoEl.videoHeight)
 * });
 * 
 * // Add to your scene container
 * container.addChild(video.sprite);
 * 
 * // Control playback
 * video.play();
 * video.pause();
 * video.hide();
 * video.show();
 * 
 * // Clean up when done
 * video.destroy();
 * ```
 */
export function createVideoSprite(config: VideoSpriteConfig): VideoSpriteInstance {
    const {
        videoPath,
        x = 0,
        y = 0,
        scale = 1.0,
        centerAnchor = true,
        loop = true,
        muted = true,
        autoplay = true,
        tag = 'main',
        fitWidth,
        fitHeight,
        fitMode = 'contain',
        onLoaded,
        onError
    } = config;

    console.log('🎥 Creating video sprite:', videoPath);

    // Create video element
    const video = document.createElement('video');
    video.src = getAssetUrl(videoPath);
    video.crossOrigin = 'anonymous';
    video.loop = loop;
    video.muted = muted;
    video.playsInline = true;
    
    // Create placeholder sprite (will be replaced when video loads)
    let sprite: PIXI.Sprite = createTaggedSprite(tag, PIXI.Texture.EMPTY);
    sprite.x = x;
    sprite.y = y;
    if (centerAnchor) {
        sprite.anchor.set(0.5);
    }

    // Track playback state
    let isLoaded = false;

    // Load video and create texture
    video.addEventListener('loadeddata', () => {
        console.log('🎥 Video loaded:', video.videoWidth, 'x', video.videoHeight);
        isLoaded = true;

        // Create texture from video
        const videoTexture = PIXI.Texture.from(video);
        sprite.texture = videoTexture;

        // Apply scaling
        if (fitWidth !== undefined || fitHeight !== undefined) {
            // Fit to specific dimensions while maintaining aspect ratio
            let targetScale = scale;
            
            if (fitWidth !== undefined && fitHeight !== undefined) {
                // Fit to both dimensions
                const scaleX = fitWidth / video.videoWidth;
                const scaleY = fitHeight / video.videoHeight;
                
                if (fitMode === 'cover') {
                    // Cover: fill entire area (may crop)
                    targetScale = Math.max(scaleX, scaleY) * scale;
                } else {
                    // Contain: fit within bounds (may have letterbox/pillarbox)
                    targetScale = Math.min(scaleX, scaleY) * scale;
                }
            } else if (fitWidth !== undefined) {
                // Fit to width
                targetScale = (fitWidth / video.videoWidth) * scale;
            } else if (fitHeight !== undefined) {
                // Fit to height
                targetScale = (fitHeight / video.videoHeight) * scale;
            }
            
            sprite.scale.set(targetScale);
        } else {
            // Simple uniform scaling
            sprite.scale.set(scale);
        }

        // Callback
        if (onLoaded) {
            onLoaded(video);
        }

        // Autoplay if enabled
        if (autoplay) {
            video.play().catch(err => {
                console.warn('🎥 Autoplay failed (user interaction may be required):', err);
            });
        }
    });

    // Error handling
    video.addEventListener('error', (e) => {
        const error = new Error(`Failed to load video: ${videoPath}`);
        console.error('🎥 Video error:', error);
        if (onError) {
            onError(error);
        }
    });

    // Start loading
    video.load();

    // Control methods
    const play = async (): Promise<void> => {
        if (!isLoaded) {
            console.warn('🎥 Video not loaded yet, waiting...');
            return;
        }
        try {
            await video.play();
        } catch (err) {
            console.warn('🎥 Play failed:', err);
        }
    };

    const pause = (): void => {
        if (!isLoaded) return;
        video.pause();
    };

    const stop = (): void => {
        if (!isLoaded) return;
        video.pause();
        video.currentTime = 0;
    };

    const show = (): void => {
        sprite.visible = true;
    };

    const hide = (): void => {
        sprite.visible = false;
    };

    const isPlaying = (): boolean => {
        if (!isLoaded) return false;
        return !video.paused && !video.ended && video.currentTime > 0;
    };

    const isVisible = (): boolean => {
        return sprite.visible;
    };

    const mute = (): void => {
        video.muted = true;
    };

    const unmute = (): void => {
        video.muted = false;
    };

    const isMuted = (): boolean => {
        return video.muted;
    };

    const getCurrentTime = (): number => {
        return video.currentTime;
    };

    const setCurrentTime = (time: number): void => {
        video.currentTime = time;
    };

    const getDuration = (): number => {
        return video.duration || 0;
    };

    const setPlaybackSpeed = (speed: number): void => {
        video.playbackRate = speed;
    };

    const destroy = (): void => {
        // Pause and clean up video
        video.pause();
        video.src = '';
        video.load(); // Reset the video element
        
        // Destroy sprite and texture
        if (sprite.texture && sprite.texture !== PIXI.Texture.EMPTY) {
            sprite.texture.destroy(true);
        }
        sprite.destroy();
    };

    return {
        sprite,
        videoElement: video,
        play,
        pause,
        stop,
        show,
        hide,
        isPlaying,
        isVisible,
        mute,
        unmute,
        isMuted,
        getCurrentTime,
        setCurrentTime,
        getDuration,
        setPlaybackSpeed,
        destroy
    };
}

