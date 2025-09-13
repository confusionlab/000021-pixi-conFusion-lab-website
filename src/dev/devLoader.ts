/*
 * Development loader that selects which scene to run via URL: ?scene=SCENE_NAME
 * Examples:
 *   http://localhost:9000/?scene=landingPageScene
 *   http://localhost:9000/?scene=testScene
 *
 * Notes:
 * - It automatically discovers all .ts files in the scenes folder
 * - Only the requested scene module is imported at startup
 * - If the module is loaded after the 'load' event already fired, we manually
 *   dispatch a 'load' to trigger that scene's existing dev auto-init logic.
 */

// Export to make this a module
export {};

// Global interface declarations
declare global {
	interface Window {
		pixiRiveScene?: {
			initPixiRiveScenes: () => void;
			setAnimationStage: (stage: number) => void;
			getAnimationStage: () => number;
			getCurrentSceneConfig: () => any;
			getAvailableScenes?: () => string[];
		};
		pixiRiveEngine?: {
			updateShadingParams: (params: { blurStrength: number; displacementRadius: number }) => void;
			setAnimationStage: (stage: number) => void;
			getAnimationStage: () => number;
		};
	}
}

declare const __DEV__: boolean;

function getSceneParam(): string | undefined {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('scene') || undefined;
    if (!raw) return undefined;
    // Sanitize: allow only letters, numbers, underscore, dash
    const safe = raw.match(/^[A-Za-z0-9_-]+$/) ? raw : undefined;
    return safe;
}

function getSceneName(): string {
    const fromParam = getSceneParam();
    return fromParam || 'landingPageScene';
}

// Get all available scene names from the scenes folder
function getAvailableScenes(): string[] {
    // Use webpack's require.context to get all .ts files in scenes folder
    const context = (require as any).context('../scenes', false, /\.ts$/);
    return context.keys()
        .map((key: string) => key.replace('./', '').replace('.ts', ''))
        .filter((name: string) => name !== 'devLoader'); // Exclude this loader itself
}

async function loadScene(sceneName: string): Promise<void> {
    const availableScenes = getAvailableScenes();
    
    if (!availableScenes.includes(sceneName)) {
        console.warn(`Scene "${sceneName}" not found. Available scenes: ${availableScenes.join(', ')}`);
        if (sceneName !== 'landingPageScene' && availableScenes.includes('landingPageScene')) {
            console.log('Falling back to landingPageScene');
            await loadScene('landingPageScene');
        }
        return;
    }

    try {
        // Dynamically import the scene using webpack's require.context
        const context = (require as any).context('../scenes', false, /\.ts$/);
        const sceneModule = await context(`./${sceneName}.ts`);
        
        // If the scene module was imported after window 'load' fired,
        // trigger the scene's onload handler once.
        if (document.readyState === 'complete') {
            window.dispatchEvent(new Event('load'));
        }
    } catch (err) {
        console.error(`Failed to load scene "${sceneName}":`, err);
        if (sceneName !== 'landingPageScene' && availableScenes.includes('landingPageScene')) {
            console.log('Falling back to landingPageScene');
            await loadScene('landingPageScene');
        }
    }
}

// Expose available scenes globally for the control panel
if (typeof window !== 'undefined') {
    window.pixiRiveScene = {
        ...(window.pixiRiveScene ?? {}),
        getAvailableScenes: getAvailableScenes
    } as Window['pixiRiveScene'];
}

(async () => {
    if (typeof __DEV__ !== 'undefined' && !__DEV__) {
        // This loader is for development only
        return;
    }
    
    const sceneName = getSceneName();
    const availableScenes = getAvailableScenes();
    console.log(`🎬 DevLoader: Available scenes: ${availableScenes.join(', ')}`);
    console.log(`🎬 DevLoader: Loading scene: ${sceneName}`);
    
    await loadScene(sceneName);
})();
