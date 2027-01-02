import type { PhotoAngle } from "#/features/photos/schemas";

/** What one drawn sample photo shows. */
export type SampleFigure = {
	angle: PhotoAngle;
	/** Build from 0 (goal) to 1 (start), which changes the outline slightly. */
	build: number;
	/** Wall color, so the photos do not look like copies of each other. */
	wall: string;
};

const SKIN = "#d9a98a";
const HAIR = "#4b3a33";
const SHIRT = "#328f97";
const SHIRT_SHADE = "#2b7d84";
const TROUSERS = "#3b4653";
const SHOES = "#f1efec";

/**
 * Draws the figure from the front or from behind.
 *
 * @param build - Build from 0 to 1.
 * @param back - Draws the view from behind.
 * @returns SVG elements.
 */
function frontFigure(build: number, back: boolean): string {
	const shoulder = 92 + build * 8;
	const waist = 66 + build * 22;
	const hip = 74 + build * 14;
	const leg = 58 + build * 8;
	const arm = shoulder + 18 + build * 8;
	const x = (offset: number) => 300 + offset;
	return `
<path d="M${x(-shoulder + 12)} 262 Q${x(-arm - 6)} 350 ${x(-arm)} 446" stroke="${SKIN}" stroke-width="32" stroke-linecap="round" fill="none"/>
<path d="M${x(shoulder - 12)} 262 Q${x(arm + 6)} 350 ${x(arm)} 446" stroke="${SKIN}" stroke-width="32" stroke-linecap="round" fill="none"/>
<path d="M${x(-hip / 2 - 2)} 440 L${x(-hip / 2 - 4)} 684" stroke="${TROUSERS}" stroke-width="${leg}" fill="none"/>
<path d="M${x(hip / 2 + 2)} 440 L${x(hip / 2 + 4)} 684" stroke="${TROUSERS}" stroke-width="${leg}" fill="none"/>
<rect x="${x(-hip - 2)}" y="410" width="${2 * hip + 4}" height="62" rx="18" fill="${TROUSERS}"/>
<rect x="${x(-hip / 2 - 38)}" y="680" width="66" height="26" rx="13" fill="${SHOES}"/>
<rect x="${x(hip / 2 - 28)}" y="680" width="66" height="26" rx="13" fill="${SHOES}"/>
<rect x="278" y="176" width="44" height="56" rx="16" fill="${SKIN}"/>
<path d="M${x(-34)} 214 Q300 ${back ? 222 : 244} ${x(34)} 214 L${x(shoulder - 6)} 232 Q${x(shoulder + 8)} 240 ${x(shoulder + 16)} 264 L${x(shoulder + 26)} 322 L${x(shoulder - 12)} 332 L${x(shoulder - 18)} 296 Q${x(waist + 4)} 352 ${x(waist)} 372 Q${x(hip)} 404 ${x(hip + 5)} 436 L${x(-hip - 5)} 436 Q${x(-hip)} 404 ${x(-waist)} 372 Q${x(-waist - 4)} 352 ${x(-shoulder + 18)} 296 L${x(-shoulder + 12)} 332 L${x(-shoulder - 26)} 322 L${x(-shoulder - 16)} 264 Q${x(-shoulder - 8)} 240 ${x(-shoulder + 6)} 232 Z" fill="${SHIRT}"/>
<ellipse cx="300" cy="142" rx="43" ry="53" fill="${back ? HAIR : SKIN}"/>
${back ? "" : `<path d="M255 142 Q252 84 300 82 Q348 84 345 142 Q338 110 300 110 Q262 110 255 142 Z" fill="${HAIR}"/>`}`;
}

/**
 * Draws the figure from the side, facing right.
 *
 * @param build - Build from 0 to 1.
 * @returns SVG elements.
 */
function sideFigure(build: number): string {
	const belly = 352 + build * 16;
	const leg = 68 + build * 8;
	return `
<path d="M302 440 L300 684" stroke="${TROUSERS}" stroke-width="${leg}" fill="none"/>
<rect x="${298 - leg / 2}" y="410" width="${leg + 10}" height="64" rx="18" fill="${TROUSERS}"/>
<rect x="268" y="680" width="94" height="26" rx="13" fill="${SHOES}"/>
<rect x="280" y="176" width="40" height="58" rx="16" fill="${SKIN}"/>
<path d="M272 216 Q300 232 326 218 Q350 246 352 290 Q${belly + 4} 340 ${belly} 380 Q${belly - 6} 412 ${belly - 14} 436 L256 436 Q262 392 258 352 Q240 270 272 216 Z" fill="${SHIRT}"/>
<path d="M298 262 Q288 350 308 446" stroke="${SKIN}" stroke-width="32" stroke-linecap="round" fill="none"/>
<path d="M298 256 L294 326" stroke="${SHIRT_SHADE}" stroke-width="44" stroke-linecap="round" fill="none"/>
<ellipse cx="304" cy="142" rx="44" ry="53" fill="${SKIN}"/>
<path d="M322 92 Q286 74 262 108 Q248 138 268 178 Q288 180 290 150 Q292 118 322 110 Z" fill="${HAIR}"/>`;
}

/**
 * Draws a sample progress photo: a simple clothed figure without a face in a
 * plain room. No real person and no generated photo is involved.
 *
 * @param figure - What to draw.
 * @returns The image as a data URL.
 */
export function drawFigure({ angle, build, wall }: SampleFigure): string {
	const figure =
		angle === "SIDE" ? sideFigure(build) : frontFigure(build, angle === "BACK");
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 600 800"><rect width="600" height="800" fill="${wall}"/><rect y="640" width="600" height="160" fill="#c9b49a"/><rect y="628" width="600" height="14" fill="#fff" opacity=".7"/><g transform="translate(45 95) scale(.85)"><ellipse cx="300" cy="708" rx="150" ry="14" opacity=".12"/>${figure}</g></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
