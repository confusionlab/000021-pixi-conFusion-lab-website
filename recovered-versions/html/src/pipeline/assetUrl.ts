declare const __DEV__: boolean;

/**
 * Utility function to get environment-based asset URLs
 * @param relativePath - The relative path to the asset
 * @returns The full URL for the asset based on the current environment
 */
export function getAssetUrl(relativePath: string): string {
	if (__DEV__) {
		return `./${relativePath}`;
	} else {
		return `https://confusion-lab-graphics.vercel.app/${relativePath}`;
	}
}
