export const DEFAULT_MAX_RENDER_DIMENSION = 1080;

export function computeResolutionScale(maxDimension: number, width: number, height: number): number {
	const largest = Math.max(width, height);
	if (!isFinite(largest) || largest <= 0) return 1;
	return largest > maxDimension ? maxDimension / largest : 1;
}

export function getCappedSize(width: number, height: number, maxDimension: number): { width: number; height: number; scale: number } {
	const scale = computeResolutionScale(maxDimension, width, height);
	const cappedWidth = Math.max(1, Math.round(width * scale));
	const cappedHeight = Math.max(1, Math.round(height * scale));
	return { width: cappedWidth, height: cappedHeight, scale };
}


