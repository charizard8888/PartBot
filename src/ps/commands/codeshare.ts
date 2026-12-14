import { ChatError } from '@/utils/chatError';

import type { NoTranslate, ToTranslate } from '@/i18n/types';
import type { PSCommand } from '@/types/chat';

const ALLOWED_USERS = new Set(['fluxrays', 'diemond35472']);
const DEFAULT_ROOM = 'groupchat-fluxrays-z';
const MULTILINE_BUFFER_MS = 200;

const DEX_SOURCES = [
	'https://raw.githubusercontent.com/charizard8888/Testing/main/data/pokedex-main.json',
	'https://raw.githubusercontent.com/charizard8888/Testing/main/data/moves-main.json',
	'https://raw.githubusercontent.com/charizard8888/Testing/main/dist/dex.min.json',
];

const ALL_TYPES = [
	'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice',
	'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug',
	'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy',
] as const;

type PokeType = (typeof ALL_TYPES)[number];

interface DexEntryRecord {
	name?: string;
	n?: string;
	type?: string;
	t?: string;
	category?: string;
	cat?: string;
	c?: string;
	basePower?: number;
	bp?: number;
	pp?: number;
	accuracy?: boolean | number;
	acc?: boolean | number;
	mons?: Record<string, DexEntryRecord>;
	dmMoves?: Record<string, DexEntryRecord>;
	abilities?: Record<string, DexEntryRecord>;
}

interface DexMinPayload {
	sdMons?: Record<string, DexEntryRecord>;
	mods?: Record<string, DexEntryRecord>;
}

const TYPE_MAP: Record<string, PokeType> = {
	normal: 'Normal', fire: 'Fire', water: 'Water', electric: 'Electric', grass: 'Grass', ice: 'Ice',
	fighting: 'Fighting', fighitng: 'Fighting', poison: 'Poison', ground: 'Ground', flying: 'Flying',
	psychic: 'Psychic', bug: 'Bug', rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark',
	steel: 'Steel', fairy: 'Fairy',
};

const CHART: Record<PokeType, Partial<Record<PokeType, number>>> = {
	Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
	Fire: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
	Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
	Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
	Grass: {
		Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2,
		Flying: 0.5, Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5,
	},
	Ice: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
	Fighting: {
		Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5,
		Bug: 0.5, Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5,
	},
	Poison: { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
	Ground: { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
	Flying: { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
	Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
	Bug: {
		Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5,
		Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5,
	},
	Rock: { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
	Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
	Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
	Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
	Steel: { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
	Fairy: { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

const CAT_MAP: Record<string, string> = {
	physical: 'Physical', phys: 'Physical',
	special: 'Special', spec: 'Special',
	status: 'Status', stat: 'Status',
};

const KNOWN_ABILITIES = new Map<string, string>([
	['speedboost', 'Speed Boost'], ['soundproof', 'Soundproof'], ['drizzle', 'Drizzle'],
	['drought', 'Drought'], ['sandstream', 'Sand Stream'], ['snowwarning', 'Snow Warning'],
	['intimidate', 'Intimidate'], ['levitate', 'Levitate'], ['suctioncups', 'Suction Cups'],
	['suctiomcaps', 'Suction Cups'], ['megalauncher', 'Mega Launcher'], ['unaware', 'Unaware'],
	['magicguard', 'Magic Guard'], ['magicbounce', 'Magic Bounce'], ['regenerator', 'Regenerator'],
	['prankster', 'Prankster'], ['sheerforce', 'Sheer Force'], ['technician', 'Technician'],
	['multiscale', 'Multiscale'], ['shadowtag', 'Shadow Tag'], ['arenatrap', 'Arena Trap'],
	['sturdy', 'Sturdy'], ['filter', 'Filter'], ['solidrock', 'Solid Rock'], ['prismarmor', 'Prism Armor'],
	['download', 'Download'], ['cursedbody', 'Cursed Body'], ['flashfire', 'Flash Fire'],
	['blaze', 'Blaze'], ['innerfocus', 'Inner Focus'], ['pixilate', 'Pixilate'], ['slushrush', 'Slush Rush'],
	['swiftswim', 'Swift Swim'], ['windrider', 'Wind Rider'], ['stormcycle', 'Storm Cycle'],
	['arcticarmor', 'Arctic Armor'], ['fissureinthefog', 'Fissure in the Fog'],
]);

const MOVE_OVERRIDES = new Map<string, string>([
	['liqiudation', 'Liquidation'], ['universalmoves', 'Universal Moves'], ['uturn', 'U-Turn'],
	['u-turn', 'U-Turn'], ['willowisp', 'Will-O-Wisp'], ['doubleedge', 'Double-Edge'],
	['trickortreat', 'Trick-or-Treat'], ['knockoff', 'Knock Off'], ['bulkup', 'Bulk Up'],
	['brickbreak', 'Brick Break'], ['closecombat', 'Close Combat'], ['drainpunch', 'Drain Punch'],
	['gunkshot', 'Gunk Shot'], ['jetpunch', 'Jet Punch'], ['raindance', 'Rain Dance'],
	['skyuppercut', 'Sky Uppercut'], ['sludgewave', 'Sludge Wave'], ['sparklyrush', 'Sparkly Rush'],
]);

const SMALL_WORDS = new Set(['of', 'the', 'and', 'in', 'on', 'to', 'a', 'an', 'for', 'with']);

const EXTRA_HEADERS = new Set([
	'moveset', 'learnset', 'important', 'flavor', 'stats', 'stat',
	'ability', 'abilities', 'type', 'types', 'moves', 'unique moves', 'notes',
]);

const CUSTOM_ITEM_SKIP = new Set([
	'stats', 'stat', 'ability', 'abilities', 'type', 'types',
	'name', 'pokemon', 'pokémon', 'mon',
]);

interface MoveSpec {
	isMove: boolean;
	type: PokeType | null;
	cat: string | null;
	bp: number | null;
	pp: number | null;
	acc: string | null;
}

interface StatsObj {
	hp: number;
	atk: number;
	def: number;
	spa: number;
	spd: number;
	spe: number;
}

interface SpreadChunk {
	name: string;
	formTag: string;
	types: PokeType[];
	stats: StatsObj | null;
	abilities: string[];
	extraText: string;
}

interface DirectMessageContext {
	message?: {
		author?: { id?: string; userid?: string };
		content?: string;
		raw?: string;
		type?: string;
		target?: { id?: string };
		reply?: (msg: NoTranslate) => void;
		send?: (msg: NoTranslate) => void;
		parent?: { send?: (msg: NoTranslate) => void };
	};
	client?: { send?: (msg: NoTranslate) => void };
	send?: (msg: NoTranslate) => void;
}

interface PendingCodeBuffer {
	ctx: DirectMessageContext;
	fallbackRoom: string;
	lines: string[];
	timer: ReturnType<typeof setTimeout>;
}

const pendingBuffers = new Map<string, PendingCodeBuffer>();

const dexCache = {
	loaded: false,
	loading: null as Promise<void> | null,
	monMap: new Map<string, string>(),
	moveMap: new Map<string, string>(),
	moveDataMap: new Map<string, Omit<MoveSpec, 'isMove'>>(),
	abilMap: new Map<string, string>(),
};

const cleanKey = (s: unknown): string => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const escIv = (s: unknown): string =>
	String(s || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

function decodeHtmlEntities(str: string): string {
	return str
		.replace(/&#x2f;/gi, '/')
		.replace(/&#47;/g, '/')
		.replace(/&#x27;/gi, "'")
		.replace(/&#39;/g, "'")
		.replace(/&quot;/gi, '"')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&amp;/gi, '&');
}

function unwrapShowdownCodeHtml(raw: string): string {
	let s = String(raw || '').replace(/\r\n?/g, '\n').trim();
	// Showdown turns "!code <multiline>" into:
	// /raw <div class="infobox"><details class="readmore code" ...><summary>line1<br />line2</summary>line3<br />line4</details></div>
	if (/^\/raw\s*<div\b/i.test(s) || /<details\b[^>]*class="[^"]*\bcode\b/i.test(s)) {
		s = s
			.replace(/^\/raw\s*/i, '')
			.replace(/<br\s*\/?>/gi, '\n')
			.replace(/<\/summary>/gi, '\n')
			.replace(/<[^>]+>/g, '');
		s = decodeHtmlEntities(s);
	}
	return s.trim();
}

const ICON_WIDTH = 32;
const ICON_HEIGHT = 14;
const ICON_STYLE = `height:${ICON_HEIGHT}px;width:${ICON_WIDTH}px;vertical-align:middle;margin-right:2px;`;

const typeSpriteUrl = (t: PokeType): string => `https://play.pokemonshowdown.com/sprites/types/${escIv(t)}.png`;
const catSpriteUrl = (c: string): string => `https://play.pokemonshowdown.com/sprites/categories/${escIv(c)}.png`;

const iconImgHtml = (src: string, alt: string): string =>
	`<img src="${src}" alt="${escIv(alt)}" width="${ICON_WIDTH}" height="${ICON_HEIGHT}" style="${ICON_STYLE}">`;

function smartTitleCase(raw: string): string {
	const s = String(raw || '').trim();
	if (!s) return '';
	const ck = cleanKey(s);
	if (MOVE_OVERRIDES.has(ck)) return MOVE_OVERRIDES.get(ck)!;
	if (KNOWN_ABILITIES.has(ck)) return KNOWN_ABILITIES.get(ck)!;

	const hasUpper = /[A-Z]/.test(s);
	const hasLower = /[a-z]/.test(s);
	if (hasUpper && hasLower && /[\s-]/.test(s)) return s;

	const spaced = s
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replace(/[-_]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return spaced
		.split(' ')
		.map((w, idx) => {
			const lw = w.toLowerCase();
			if (idx > 0 && SMALL_WORDS.has(lw)) return lw;
			if (lw === 'uturn') return 'U-Turn';
			return lw.charAt(0).toUpperCase() + lw.slice(1);
		})
		.join(' ');
}

function looksProperName(val: unknown, key: string): val is string {
	if (typeof val !== 'string' || !val.trim()) return false;
	const t = val.trim();
	if (t.length > 40) return false;
	if (cleanKey(t) !== cleanKey(key) && t.includes(' ')) return true;
	return /[A-Z]/.test(t) && !/^[A-Z0-9_]+$/.test(t);
}

function indexEntries(obj: unknown, targetMap: Map<string, string>, isMoveObj: boolean): void {
	if (!obj || typeof obj !== 'object') return;
	for (const [k, v] of Object.entries(obj as Record<string, DexEntryRecord>)) {
		const ck = cleanKey(k);
		if (!ck) continue;
		if (v && typeof v === 'object') {
			const cand = v.name || v.n;
			if (looksProperName(cand, k)) {
				targetMap.set(ck, cand.trim());
			} else if (!targetMap.has(ck)) {
				targetMap.set(ck, smartTitleCase(String(cand || k)));
			}
			if (isMoveObj) {
				const mType = TYPE_MAP[cleanKey(v.type || v.t || '')] || null;
				const mCat = CAT_MAP[cleanKey(v.category || v.cat || v.c || '')] || null;
				const mBp = typeof v.basePower === 'number' ? v.basePower : typeof v.bp === 'number' ? v.bp : null;
				const mPp = typeof v.pp === 'number' ? v.pp : null;
				let mAcc: string | null = null;
				if (v.accuracy === true || v.acc === true) mAcc = '—';
				else if (typeof v.accuracy === 'number') mAcc = `${v.accuracy}%`;
				else if (typeof v.acc === 'number') mAcc = `${v.acc}%`;
				if (mType || mCat || mBp !== null || mPp !== null || mAcc !== null) {
					dexCache.moveDataMap.set(ck, { type: mType, cat: mCat, bp: mBp, pp: mPp, acc: mAcc });
				}
			}
		} else if (!targetMap.has(ck)) {
			targetMap.set(ck, smartTitleCase(k));
		}
	}
}

async function ensureDex(): Promise<void> {
	if (dexCache.loaded) return;
	if (dexCache.loading) return dexCache.loading;

	dexCache.loading = (async () => {
		try {
			const [rPoke, rMoves, rMin] = await Promise.allSettled(
				DEX_SOURCES.map(u => fetch(u).then(r => (r.ok ? r.json() : null)))
			);
			const pokedex = rPoke.status === 'fulfilled' ? rPoke.value : null;
			const moves = rMoves.status === 'fulfilled' ? rMoves.value : null;
			const dexMin = rMin.status === 'fulfilled' ? (rMin.value as DexMinPayload | null) : null;

			dexCache.monMap.clear();
			dexCache.moveMap.clear();
			dexCache.moveDataMap.clear();
			dexCache.abilMap.clear();

			for (const [k, v] of KNOWN_ABILITIES.entries()) dexCache.abilMap.set(k, v);
			for (const [k, v] of MOVE_OVERRIDES.entries()) dexCache.moveMap.set(k, v);

			indexEntries(pokedex, dexCache.monMap, false);
			indexEntries(moves, dexCache.moveMap, true);

			if (dexMin && typeof dexMin === 'object') {
				indexEntries(dexMin.sdMons, dexCache.monMap, false);
				for (const mod of Object.values(dexMin.mods || {})) {
					if (!mod || typeof mod !== 'object') continue;
					indexEntries(mod.mons, dexCache.monMap, false);
					indexEntries(mod.dmMoves, dexCache.moveMap, true);
					indexEntries(mod.abilities, dexCache.abilMap, false);
				}
			}
			dexCache.loaded = true;
		} catch {
			for (const [k, v] of KNOWN_ABILITIES.entries()) dexCache.abilMap.set(k, v);
			for (const [k, v] of MOVE_OVERRIDES.entries()) dexCache.moveMap.set(k, v);
		} finally {
			dexCache.loading = null;
		}
	})();

	return dexCache.loading;
}

function withinEditDist2(a: string, b: string): boolean {
	const la = a.length;
	const lb = b.length;
	if (Math.abs(la - lb) > 2) return false;
	if (a === b) return true;
	const dp = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
	for (let i = 0; i <= la; i++) dp[i][0] = i;
	for (let j = 0; j <= lb; j++) dp[0][j] = j;
	for (let i = 1; i <= la; i++) {
		let rowMin = 99;
		for (let j = 1; j <= lb; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			let v = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
				v = Math.min(v, dp[i - 2][j - 2] + cost);
			}
			dp[i][j] = v;
			if (v < rowMin) rowMin = v;
		}
		if (rowMin > 2) return false;
	}
	return dp[la][lb] <= 2;
}

function fuzzyLookup(ck: string, map: Map<string, string>): string | null {
	if (map.has(ck)) return map.get(ck)!;
	if (ck.length < 6) return null;
	for (const [k, label] of map.entries()) {
		if (k[0] === ck[0] && withinEditDist2(ck, k)) return label;
	}
	return null;
}

function extractTypes(str: string): PokeType[] {
	const raw = String(str || '').replace(/\(.*?\)/g, '').trim();
	if (!raw) return [];
	const tokens = raw
		.split(/[\s\t\/|\-,&]+/)
		.map(s => s.trim().toLowerCase().replace(/[^a-z]/g, ''))
		.filter(w => w && w !== 'type' && w !== 'types' && w !== 'typing' && w !== 'and');
	if (!tokens.length || tokens.length > 3) return [];
	const out: PokeType[] = [];
	for (const t of tokens) {
		if (!TYPE_MAP[t]) return [];
		if (!out.includes(TYPE_MAP[t])) out.push(TYPE_MAP[t]);
	}
	return out;
}

function extractStats(str: string): StatsObj | null {
	const s = String(str || '').replace(/\(bst\s*[:=]?\s*\d+\)/gi, '').trim();
	const delim = s.match(
		/(?:^|[^\d])(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})(?:$|[^\d])/
	);
	if (delim) {
		const nums = [delim[1], delim[2], delim[3], delim[4], delim[5], delim[6]].map(Number);
		if (nums.every(n => n >= 0 && n <= 255)) {
			return { hp: nums[0], atk: nums[1], def: nums[2], spa: nums[3], spd: nums[4], spe: nums[5] };
		}
	}
	const hp = s.match(/\b(?:hp|health)\s*[:=\-]?\s*(\d{1,3})\b/i);
	const atk = s.match(/\b(?:atk|attack)\s*[:=\-]?\s*(\d{1,3})\b/i);
	const def = s.match(/\b(?:def|defense)\s*[:=\-]?\s*(\d{1,3})\b/i);
	const spa = s.match(/\b(?:spa|sp\.?\s*atk|special\s*attack)\s*[:=\-]?\s*(\d{1,3})\b/i);
	const spd = s.match(/\b(?:spd|sp\.?\s*def|special\s*defense)\s*[:=\-]?\s*(\d{1,3})\b/i);
	const spe = s.match(/\b(?:spe|spd_stat|speed)\s*[:=\-]?\s*(\d{1,3})\b/i);
	const hits = [hp, atk, def, spa, spd, spe].filter(Boolean).length;
	if (hits >= 5) {
		return {
			hp: hp ? Number(hp[1]) : 0,
			atk: atk ? Number(atk[1]) : 0,
			def: def ? Number(def[1]) : 0,
			spa: spa ? Number(spa[1]) : 0,
			spd: spd ? Number(spd[1]) : 0,
			spe: spe ? Number(spe[1]) : 0,
		};
	}
	return null;
}

function splitAbilityOrMoveList(raw: string, allowSlash = false): string[] {
	const sep = allowSlash ? /(?:,|\/|\t+)/ : /(?:,|\t+)/;
	return String(raw || '')
		.split(sep)
		.map(s => s.trim())
		.filter(Boolean);
}

function resolveAbility(raw: string): string {
	const s = String(raw || '').trim();
	if (!s) return '';
	const hit = fuzzyLookup(cleanKey(s), dexCache.abilMap);
	return hit || smartTitleCase(s);
}

function looksLikeMoveListLine(line: string): boolean {
	const items = splitAbilityOrMoveList(line);
	if (items.length < 2) return false;
	let hits = 0;
	for (const it of items) {
		const ck = cleanKey(it);
		if (MOVE_OVERRIDES.has(ck) || fuzzyLookup(ck, dexCache.moveMap)) hits++;
	}
	return hits >= 2 || (items.length >= 3 && hits >= 1);
}

function looksLikeAbilityListLine(line: string): boolean {
	if (/^(?:ability|abilities)\s*[:\-]/i.test(line) || /\babilit(?:y|ies)\b/i.test(line)) return true;
	const items = splitAbilityOrMoveList(line);
	if (!items.length || items.length > 4) return false;
	let abHits = 0;
	let moveHits = 0;
	for (const it of items) {
		const ck = cleanKey(it);
		if (fuzzyLookup(ck, dexCache.abilMap)) abHits++;
		if (MOVE_OVERRIDES.has(ck) || dexCache.moveMap.has(ck)) moveHits++;
	}
	return abHits >= 1 && abHits >= moveHits;
}

function hasExplicitMoveMetric(text: string): boolean {
	return (
		/\b\d{1,3}\s*bp\b|\b(?:bp|base\s*power)\s*[:=]?\s*\d{1,3}\b|\b\d{1,2}\s*pp\b|\bpp\s*[:=]?\s*\d{1,2}\b/i.test(text) ||
		/\b\d{1,3}\s*%\s*(?:acc|accuracy)\b|\b\d{1,3}\s*(?:acc|accuracy)\b|\b(?:acc|accuracy)\s*[:=]?\s*\d{1,3}\b/i.test(text) ||
		/\b(?:never\s*miss(?:es)?|always\s*hit(?:s)?)\b|\b(?:physical|special|status)\s+move\b/i.test(text)
	);
}

function hasExplicitCategory(text: string): boolean {
	return /\b(?:physical|phys|special|spec|status|stat)\b/i.test(text);
}

function parseMoveSpec(title: string, desc: string, declaredAbilities: string[]): MoveSpec {
	const cleanTitle = String(title || '').trim();
	const cleanDesc = String(desc || '').trim();
	const combined = `${cleanTitle} ${cleanDesc}`;
	const titleKey = cleanKey(cleanTitle);

	const isDeclaredAbility = (declaredAbilities || []).some(a => cleanKey(a) === titleKey);
	const isDexAbility = Boolean(fuzzyLookup(titleKey, dexCache.abilMap));
	const isDexMove = dexCache.moveMap.has(titleKey) || MOVE_OVERRIDES.has(titleKey);

	const hasMetric = hasExplicitMoveMetric(combined);
	const hasCat = hasExplicitCategory(combined);
	const wordCount = cleanDesc.split(/\s+/).filter(Boolean).length;
	const numberCount = (cleanDesc.match(/\b\d+(?:\.\d+)?%?\b/g) || []).length;

	const nonMoveHint =
		/\b(?:ability|abilities|held\s*item|item\s*to\s*be\s*held|reversion|status\s*changes|boosts\s+evasion|immune\s+to\s+\w+\s+damage)\b/i;

	if (isDeclaredAbility) {
		return { isMove: false, type: null, cat: null, bp: null, pp: null, acc: null };
	}
	if (!hasMetric && !hasCat && !isDexMove && (isDexAbility || (wordCount >= 14 && numberCount <= 3) || nonMoveHint.test(combined))) {
		return { isMove: false, type: null, cat: null, bp: null, pp: null, acc: null };
	}

	const dexSpec = dexCache.moveDataMap.get(titleKey) || { type: null, cat: null, bp: null, pp: null, acc: null };
	let bp = dexSpec.bp;
	let pp = dexSpec.pp;
	let acc = dexSpec.acc;
	let type = dexSpec.type;
	let cat = dexSpec.cat;

	const bpMatch = combined.match(/\b(\d{1,3})\s*bp\b/i) || combined.match(/\b(?:bp|base\s*power)\s*[:=]?\s*(\d{1,3})\b/i);
	if (bpMatch) bp = Number(bpMatch[1]);

	const ppMatch = combined.match(/\b(\d{1,2})\s*pp\b/i) || combined.match(/\bpp\s*[:=]?\s*(\d{1,2})\b/i);
	if (ppMatch) pp = Number(ppMatch[1]);

	const accMatch =
		combined.match(/\b(\d{1,3})\s*%\s*(?:acc|accuracy)?\b/i) ||
		combined.match(/\b(\d{1,3})\s*(?:acc|accuracy)\b/i) ||
		combined.match(/\b(?:acc|accuracy)\s*[:=]?\s*(\d{1,3})\s*%?\b/i);
	if (accMatch) acc = `${accMatch[1]}%`;
	else if (/\b(?:never\s*miss(?:es)?|always\s*hit(?:s)?)\b/i.test(combined)) acc = '—';

	for (const t of Object.keys(TYPE_MAP)) {
		if (new RegExp(`\\b${t}\\b`, 'i').test(combined) && !/^type$/i.test(t)) {
			type = TYPE_MAP[t];
			break;
		}
	}
	for (const [k, v] of Object.entries(CAT_MAP)) {
		if (new RegExp(`\\b${k}\\b`, 'i').test(combined)) {
			cat = v;
			break;
		}
	}
	return { isMove: Boolean(hasMetric || hasCat || isDexMove), type, cat, bp, pp, acc };
}

function formatMoveBadgesHtml(spec: MoveSpec): string {
	const badges: string[] = [];
	if (spec.type) {
		badges.push(iconImgHtml(typeSpriteUrl(spec.type), spec.type));
	}
	if (spec.cat) {
		badges.push(iconImgHtml(catSpriteUrl(spec.cat), spec.cat));
	}
	const meta: string[] = [];
	if (spec.bp !== null && spec.bp > 0) meta.push(`${spec.bp} BP`);
	if (spec.pp !== null) meta.push(`${spec.pp} PP`);
	if (spec.acc !== null) meta.push(`${spec.acc}`);
	const compactTag = meta.length ? ` <span style="color:#9fb0c7;font-size:11px;">(${escIv(meta.join(' · '))})</span>` : '';
	return `${badges.join('')}${compactTag}`;
}

function chunkMovesSix(moves: string[]): string[] {
	const out: string[] = [];
	for (let i = 0; i < moves.length; i += 6) {
		out.push(moves.slice(i, i + 6).map(m => escIv(m)).join(', '));
	}
	return out;
}

function formatExtraRichHtml(rawExtra: string, declaredAbilities: string[]): { html: string; count: number } {
	const lines = String(rawExtra || '').split('\n').map(l => l.trim()).filter(Boolean);
	if (!lines.length) return { html: '', count: 0 };

	const chunks: string[] = [];
	let looseMoves: string[] = [];
	let entryCount = 0;

	const flushLooseMoves = () => {
		if (!looseMoves.length) return;
		entryCount += looseMoves.length;
		chunks.push(`<b>Moves:</b><br>${chunkMovesSix(looseMoves).join('<br>')}`);
		looseMoves = [];
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (/^(?:important|flavor|moves|unique moves|learnset)\s*[:\-]/i.test(line)) {
			flushLooseMoves();
			const m = line.match(/^(Important|Flavor|Moves|Unique Moves|Learnset)\s*[:\-]\s*(.*)$/i);
			const label = m ? m[1] : 'Moves';
			const list = splitAbilityOrMoveList(m ? m[2] : line);
			entryCount += list.length || 1;
			chunks.push(`<b>${escIv(label)}:</b>` + (list.length ? `<br>${chunkMovesSix(list).join('<br>')}` : ''));
			continue;
		}

		const customItem = line.match(/^([A-Za-z0-9'(). -]{2,45})\s*(?::|—|–|-)\s*(.+)$/);
		if (customItem) {
			flushLooseMoves();
			entryCount++;
			const title = customItem[1].trim();
			let desc = customItem[2].trim();
			while (
				i + 1 < lines.length &&
				!/^(?:important|flavor|moves|unique moves|learnset)\s*[:\-]/i.test(lines[i + 1]) &&
				!/^([A-Za-z0-9'(). -]{2,45})\s*(?::|—|–|-)\s*(.+)$/.test(lines[i + 1]) &&
				!looksLikeMoveListLine(lines[i + 1]) &&
				lines[i + 1].split(/\s+/).length >= 4
			) {
				i++;
				desc += ` ${lines[i]}`;
			}
			if (!CUSTOM_ITEM_SKIP.has(title.toLowerCase())) {
				const spec = parseMoveSpec(title, desc, declaredAbilities);
				const metaHtml = spec.isMove ? ` ${formatMoveBadgesHtml(spec)}` : '';
				chunks.push(`<b>${escIv(title)}</b>${metaHtml}: ${escIv(desc)}`);
				continue;
			}
		}

		if (looksLikeMoveListLine(line)) {
			looseMoves.push(...splitAbilityOrMoveList(line));
			continue;
		}

		flushLooseMoves();
		entryCount++;
		chunks.push(escIv(line));
	}

	flushLooseMoves();
	return { html: chunks.join('<br><br>'), count: entryCount };
}

function buildWeaknessResistanceHtml(types: PokeType[]): string {
	if (!types || !types.length) return '';
	const weak4: PokeType[] = [];
	const weak2: PokeType[] = [];
	const resist05: PokeType[] = [];
	const resist025: PokeType[] = [];
	const immune0: PokeType[] = [];

	for (const atkType of ALL_TYPES) {
		let mult = 1;
		for (const defType of types) {
			const row = CHART[atkType] || {};
			mult *= row[defType] !== undefined ? row[defType]! : 1;
		}
		if (mult === 0) immune0.push(atkType);
		else if (mult >= 4) weak4.push(atkType);
		else if (mult > 1) weak2.push(atkType);
		else if (mult > 0 && mult <= 0.25) resist025.push(atkType);
		else if (mult > 0 && mult < 1) resist05.push(atkType);
	}

	const typeIcon = (t: PokeType) => iconImgHtml(typeSpriteUrl(t), t);
	const rows: string[] = [];
	if (weak4.length) rows.push(`<b>4x Weak:</b> ${weak4.map(typeIcon).join('')}`);
	if (weak2.length) rows.push(`<b>2x Weak:</b> ${weak2.map(typeIcon).join('')}`);
	if (resist05.length) rows.push(`<b>0.5x Resist:</b> ${resist05.map(typeIcon).join('')}`);
	if (resist025.length) rows.push(`<b>0.25x Resist:</b> ${resist025.map(typeIcon).join('')}`);
	if (immune0.length) rows.push(`<b>0x Immune:</b> ${immune0.map(typeIcon).join('')}`);
	if (!rows.length) return '';

	const boxStyle =
		'line-height:1.45;margin-top:3px;padding-left:6px;border-left:2px solid #666;' +
		'display:flex;flex-wrap:wrap;gap:8px;align-items:center;';
	const rowHtml = rows.map(r => `<span style="display:inline-flex;align-items:center;gap:2px;">${r}</span>`).join('');

	return (
		`<details style="margin-top:3px;">` +
		`<summary style="cursor:pointer;font-size:11.5px;"><b>Weakness / Resistance</b></summary>` +
		`<div style="${boxStyle}">${rowHtml}</div>` +
		`</details>`
	);
}

function normalizePairedLines(rawLines: string[]): string[] {
	const merged: string[] = [];
	for (let i = 0; i < rawLines.length; i++) {
		const cur = rawLines[i].trim();
		const nxt = (rawLines[i + 1] || '').trim();
		if (/^(?:ability|abilities|type|types|stats?|name|pokemon|pokémon|mon)\s*[:\-]?\s*$/i.test(cur) && nxt) {
			merged.push(`${cur.replace(/[:\-]+$/, '').trim()}: ${nxt}`);
			i++;
		} else {
			merged.push(cur);
		}
	}
	return merged;
}

function expandCompactInlineLines(lines: string[]): string[] {
	const statRx =
		/(?:^|[^\d])(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})\s*(?:[\/|,\t]+|\s+)\s*(\d{1,3})(?:$|[^\d])/;
	const out: string[] = [];

	for (const line of lines) {
		const st = extractStats(line);
		const matchedStr = st ? line.match(statRx) : null;
		if (!matchedStr) {
			out.push(line);
			continue;
		}

		const fullMatch = matchedStr[0];
		const statOnly = fullMatch.replace(/^[^\d]+|[^\d]+$/g, '').trim();
		const idx = line.indexOf(fullMatch);
		const before = line.slice(0, idx + (fullMatch.startsWith(statOnly) ? 0 : 1)).trim();
		const after = line.slice(idx + fullMatch.length).trim();

		if (before) {
			const parts = before.split(/[\s\t]+/);
			const foundTypes: PokeType[] = [];
			const nameTokens: string[] = [];
			for (const p of parts) {
				const pt = extractTypes(p);
				if (pt.length && !foundTypes.length) foundTypes.push(...pt);
				else if (foundTypes.length) {
					const lt = extractTypes(p);
					if (lt.length) foundTypes.push(...lt);
					else nameTokens.push(p);
				} else {
					nameTokens.push(p);
				}
			}
			if (nameTokens.length) out.push(nameTokens.join(' '));
			if (foundTypes.length) out.push(foundTypes.join('/'));
		}
		out.push(statOnly);

		if (after) {
			const commaIdx = after.indexOf(',');
			const tabIdx = after.indexOf('\t');
			const sepIdx = commaIdx !== -1 && tabIdx !== -1 ? Math.min(commaIdx, tabIdx) : Math.max(commaIdx, tabIdx);
			if (sepIdx !== -1) {
				const headWords = after.slice(0, sepIdx).trim().split(/\s+/).filter(Boolean);
				const tailPart = after.slice(sepIdx + 1).trim();
				let abilEndIdx = 0;
				for (let w = 0; w < headWords.length; w++) {
					if (fuzzyLookup(cleanKey(headWords.slice(0, w + 1).join(' ')), dexCache.abilMap)) {
						abilEndIdx = w + 1;
					}
				}
				if (abilEndIdx === 0 && headWords.length >= 2 && !dexCache.moveMap.has(cleanKey(headWords[0]))) {
					abilEndIdx = 1;
				}
				if (abilEndIdx > 0) {
					out.push(`Ability: ${headWords.slice(0, abilEndIdx).join(' ')}`);
					const combinedMoves = [headWords.slice(abilEndIdx).join(' '), tailPart].filter(Boolean).join(', ');
					if (combinedMoves) out.push(`Moves: ${combinedMoves}`);
					continue;
				}
			}
			out.push(after);
		}
	}
	return out;
}

function isNewMonOrSpreadStart(line: string, nextLine: string): boolean {
	if (/^([A-Za-z0-9'(). -]{2,45})\s*:\s*$/.test(line)) {
		const h = line.replace(/:\s*$/, '').trim().toLowerCase();
		if (!EXTRA_HEADERS.has(h)) return true;
	}
	const dash = line.match(/^([A-Za-z0-9'(). -]{2,40})\s*(?:-|\||—|–)\s*(.+)$/);
	if (dash) {
		if (extractTypes(dash[2]).length > 0) return true;
		if (nextLine && /^types?\s*[:\-]/i.test(nextLine.trim())) return true;
	}
	return false;
}

function parseSpreadChunk(lines: string[]): SpreadChunk {
	let name = '';
	let formTag = '';
	let types: PokeType[] = [];
	let abilities: string[] = [];
	let stats: StatsObj | null = null;
	const extra: string[] = [];
	const remaining: string[] = [];

	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (!line) continue;

		const st = extractStats(line);
		if (st && !stats) { stats = st; continue; }

		const natName = line.match(/^(?:this\s+(?:mon|pokemon|pokémon)\s+is|name|pokemon|pokémon|mon)\s*[:\-]?\s*(.+)$/i);
		if (natName && !name) {
			const n = natName[1].trim().replace(/[.!]+$/, '');
			name = n.charAt(0).toUpperCase() + n.slice(1);
			continue;
		}

		const inlineTypeAbil = line.match(/^([A-Za-z\/|\-&\t ]+?)\s+abilit(?:y|ies)\s*[:\-]\s*(.+)$/i);
		if (inlineTypeAbil) {
			const pt = extractTypes(inlineTypeAbil[1]);
			if (pt.length && !types.length) types = pt;
			if (!abilities.length) {
				abilities = splitAbilityOrMoveList(inlineTypeAbil[2], true).map(resolveAbility).filter(Boolean);
			}
			continue;
		}

		const abPre = line.match(/^(?:ability|abilities)\s*[:\-]\s*(.+)$/i);
		if (abPre && !abilities.length) {
			abilities = splitAbilityOrMoveList(abPre[1], true).map(resolveAbility).filter(Boolean);
			continue;
		}
		const abSuf = line.match(/^(.+?)\s+abilit(?:y|ies)\s*$/i);
		if (abSuf && !abilities.length) {
			abilities = splitAbilityOrMoveList(abSuf[1], true).map(resolveAbility).filter(Boolean);
			continue;
		}

		const tyPre = line.match(/^(?:type|types)\s*[:\-]\s*(.+)$/i);
		if (tyPre && !types.length) {
			const pt = extractTypes(tyPre[1]);
			if (pt.length) { types = pt; continue; }
		}
		if (/\btypes?\s*$/i.test(line) && !types.length) {
			const pt = extractTypes(line);
			if (pt.length) { types = pt; continue; }
		}

		const dsh = line.match(/^([A-Za-z0-9'(). -]{2,40})\s*(?:-|\||—|–)\s*(.+)$/);
		if (dsh && !name) {
			const pt = extractTypes(dsh[2]);
			if (pt.length) {
				name = dsh[1].trim();
				if (!types.length) types = pt;
				continue;
			}
		}

		remaining.push(line);
	}

	for (const line of remaining) {
		const lt = extractTypes(line);
		if (lt.length) {
			if (!types.length) types = lt;
			continue;
		}
		if (!name) {
			const col = line.match(/^([A-Za-z0-9'(). -]{2,45})\s*:\s*$/);
			if (col) { name = col[1].trim(); continue; }
		}
		if (!abilities.length && looksLikeAbilityListLine(line)) {
			abilities = splitAbilityOrMoveList(line, true).map(resolveAbility).filter(Boolean);
			continue;
		}
		if (!name && !/[,\t]/.test(line) && !/^(?:moveset|learnset|important|flavor|stats?|ability|abilities|type|types|hp\b)\b/i.test(line)) {
			const ck = cleanKey(line);
			if (dexCache.monMap.has(ck)) { name = dexCache.monMap.get(ck)!; continue; }
			if (line.split(/\s+/).length <= 5 && line.length <= 42) {
				name = line.replace(/[:\-]+$/, '').trim();
				continue;
			}
		}
		extra.push(line);
	}

	const parenForm = name.match(/^(.+?)\s*\(([^)]+)\)$/);
	if (parenForm) {
		name = parenForm[1].trim();
		formTag = parenForm[2].trim();
	} else {
		const dashForm = name.match(/^(.+?)\s+-\s+([A-Za-z0-9' -]{2,24})$/);
		if (dashForm) {
			name = dashForm[1].trim();
			formTag = dashForm[2].trim();
		}
	}

	return { name: name || 'Unknown Mon', formTag, types, stats, abilities, extraText: extra.join('\n') };
}

function parseSpreads(raw: string): SpreadChunk[] {
	const clean = unwrapShowdownCodeHtml(raw);
	const rawLines = clean.split('\n').map(l => l.trim()).filter(Boolean);
	const lines = expandCompactInlineLines(normalizePairedLines(rawLines));
	if (!lines.length) return [];

	const chunks: string[][] = [];
	let cur: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (i > 0 && isNewMonOrSpreadStart(lines[i], lines[i + 1] || '') && cur.length) {
			chunks.push(cur);
			cur = [lines[i]];
		} else {
			cur.push(lines[i]);
		}
	}
	if (cur.length) chunks.push(cur);

	const spreads: SpreadChunk[] = [];
	for (let c = 0; c < chunks.length; c++) {
		const p = parseSpreadChunk(chunks[c]);
		if (c > 0 && !p.stats && !p.types.length && !p.abilities.length && spreads.length) {
			const prev = spreads[spreads.length - 1].extraText;
			spreads[spreads.length - 1].extraText = (prev ? prev + '\n' : '') + chunks[c].join('\n');
		} else {
			spreads.push(p);
		}
	}
	return spreads;
}

function sableyeStyleCard(f: SpreadChunk): string {
	const typeImgs = f.types.map(t => iconImgHtml(typeSpriteUrl(t), t)).join('');

	const a0 = f.abilities[0] ? escIv(f.abilities[0]) : '';
	const a1 = f.abilities[1] ? escIv(f.abilities[1]) : '';
	const a2 = f.abilities[2] ? escIv(f.abilities[2]) : '';
	const abStyle = 'width:auto;min-width:78px;padding-right:6px;white-space:nowrap;line-height:1.25;';
	const twoAbilHtml = a0 || a1 ? `<span class="col twoabilitycol" style="${abStyle}">${a0}${a1 ? '<br>' + a1 : ''}</span>` : '';
	const hiddenAbilHtml = a2 ? `<span class="col abilitycol" style="${abStyle}"><em>${a2}</em></span>` : '';

	const s = f.stats || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
	const bst = s.hp + s.atk + s.def + s.spa + s.spd + s.spe;
	const formBadge = f.formTag
		? ` <span style="font-size:10.5px;padding:0 4px;border-radius:3px;border:1px solid #555;color:inherit;">${escIv(f.formTag)}</span>`
		: '';

	const nameStyle = 'width:auto;min-width:100px;padding-right:4px;white-space:nowrap;color:inherit;text-decoration:none;';
	const statRowHtml =
		`<span class="col statcol"><em>HP</em><br>${s.hp}</span> ` +
		`<span class="col statcol"><em>Atk</em><br>${s.atk}</span> ` +
		`<span class="col statcol"><em>Def</em><br>${s.def}</span> ` +
		`<span class="col statcol"><em>SpA</em><br>${s.spa}</span> ` +
		`<span class="col statcol"><em>SpD</em><br>${s.spd}</span> ` +
		`<span class="col statcol"><em>Spe</em><br>${s.spe}</span> ` +
		`<span class="col bstcol"><em>BST<br>${bst}</em></span>`;

	return (
		`<ul class="utilichart" style="margin:0;">` +
		`<li class="result" style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:2px 0;">` +
		`<span class="col pokemonnamecol" style="${nameStyle}"><span style="font-weight:600;">${escIv(f.name)}</span>${formBadge}</span>` +
		`<span class="col typecol" style="width:auto;min-width:60px;padding-right:4px;white-space:nowrap;">${typeImgs}</span>` +
		`<span style="display:inline-flex;align-items:center;min-height:24px;">${twoAbilHtml}${hiddenAbilHtml}</span>` +
		`<span style="display:inline-flex;align-items:center;min-height:24px;">${statRowHtml}</span>` +
		`</li>` +
		`<li style="clear: both"></li>` +
		`</ul>`
	);
}

function buildSpreadsHtml(spreads: SpreadChunk[]): string {
	if (!spreads.length) return sableyeStyleCard(parseSpreadChunk([]));
	const detailStyle = 'font-size:11.5px;line-height:1.35;margin-top:3px;padding-left:6px;border-left:2px solid #666;';

	return spreads
		.map((sp, idx) => {
			const card = sableyeStyleCard(sp);
			const extra = formatExtraRichHtml(sp.extraText, sp.abilities);
			const learnsetBlock = extra.html
				? `<details style="margin-top:3px;"><summary style="cursor:pointer;font-size:11.5px;"><b>Details &amp; Learnset (${extra.count})</b></summary><div style="${detailStyle}">${extra.html}</div></details>`
				: '';
			const weaknessBlock = buildWeaknessResistanceHtml(sp.types);
			const sep = idx > 0 ? '<div style="margin-top:8px;padding-top:6px;border-top:1px solid #555;">' : '<div>';
			return `${sep}${card}${learnsetBlock}${weaknessBlock}</div>`;
		})
		.join('');
}

function dispatchRawPayload(ctx: DirectMessageContext, payload: NoTranslate): void {
	if (typeof ctx.client?.send === 'function') {
		ctx.client.send(payload);
	} else if (typeof ctx.message?.parent?.send === 'function') {
		ctx.message.parent.send(payload);
	} else if (typeof ctx.message?.send === 'function') {
		ctx.message.send(payload);
	} else if (typeof ctx.send === 'function') {
		ctx.send(payload);
	} else {
		ctx.message?.reply?.(payload);
	}
}

async function broadcastSpreadBody(
	ctx: DirectMessageContext,
	rawBody: string,
	fallbackRoom: string
): Promise<void> {
	const unwrapped = unwrapShowdownCodeHtml(rawBody);
	const match = unwrapped.match(/^(?:([a-z0-9-]+)\s*\|\s*)?([\s\S]+)$/i);
	const targetRoom = match?.[1] ? match[1].toLowerCase() : fallbackRoom;
	const body = (match?.[2] ?? '').trim();

	if (!body) {
		throw new ChatError('Usage: !code [roomid |] <multiline Pokemon spread text>' as ToTranslate);
	}

	await ensureDex();
	const spreads = parseSpreads(body);
	const htmlOut = buildSpreadsHtml(spreads);
	const payload = `${targetRoom}|/addhtmlbox ${htmlOut}` as NoTranslate;
	dispatchRawPayload(ctx, payload);
}

async function flushPendingBuffer(bufferKey: string): Promise<void> {
	const entry = pendingBuffers.get(bufferKey);
	if (!entry) return;
	pendingBuffers.delete(bufferKey);
	const combined = entry.lines.join('\n').trim();
	try {
		await broadcastSpreadBody(entry.ctx, combined, entry.fallbackRoom);
	} catch (err) {
		const errText = err instanceof Error ? err.message : String(err);
		entry.ctx.message?.reply?.(errText as NoTranslate);
	}
}

export function hasPendingCodeBuffer(authorId: string): boolean {
	return pendingBuffers.has(cleanKey(authorId));
}

function isShowdownCodeHtmlPacket(raw: string): boolean {
	const t = raw.trim();
	return /^\/raw\s*<div\b/i.test(t) && /<details\b[^>]*class="[^"]*\bcode\b/i.test(t);
}

export async function tryHandleDirectCodeMessage(ctx: DirectMessageContext): Promise<boolean> {
	const msg = ctx.message;
	const rawText = msg?.content || msg?.raw || '';
	if (!rawText) return false;

	const authorId = cleanKey(msg?.author?.userid || msg?.author?.id || '');
	if (!ALLOWED_USERS.has(authorId)) return false;

	const fallbackRoom = msg?.type === 'chat' && msg?.target?.id ? msg.target.id : DEFAULT_ROOM;

	// Case 1: Showdown server already wrapped "!code ..." into "/raw <div class="infobox"><details class="readmore code">..."
	if (isShowdownCodeHtmlPacket(rawText)) {
		try {
			await broadcastSpreadBody(ctx, rawText, fallbackRoom);
		} catch (err) {
			const errText = err instanceof Error ? err.message : String(err);
			msg?.reply?.(errText as NoTranslate);
		}
		return true;
	}

	// Case 2: Raw "!code" / "!codeHTML" lines sent without server HTML wrapping
	const normalized = rawText.replace(/\r\n?/g, '\n').trim();
	const directMatch = normalized.match(/^!code(?:html)?(?:\s+([\s\S]+))?$/i);

	if (directMatch) {
		const existing = pendingBuffers.get(authorId);
		if (existing) clearTimeout(existing.timer);
		const firstPart = (directMatch[1] || '').trim();
		const lines = firstPart ? [firstPart] : [];
		const timer = setTimeout(() => {
			void flushPendingBuffer(authorId);
		}, MULTILINE_BUFFER_MS);
		pendingBuffers.set(authorId, { ctx, fallbackRoom, lines, timer });
		return true;
	}

	const active = pendingBuffers.get(authorId);
	if (active) {
		clearTimeout(active.timer);
		if (normalized) active.lines.push(normalized);
		active.timer = setTimeout(() => {
			void flushPendingBuffer(authorId);
		}, MULTILINE_BUFFER_MS);
		return true;
	}

	return false;
}

export const command: PSCommand = {
	name: 'codeshare',
	help: 'Parses a Pokémon spread and posts a Showdown utilichart HTML card to a room.',
	syntax: 'CMD [roomid |] <spread text>',
	flags: { allowPMs: true },
	aliases: ['cs'],
	perms: 'regular',
	categories: ['utility'],
	async run(ctx) {
		const { message, originalCommand: [originalCommand], arg, $T, checkPermissions } = ctx;
		if (!ALLOWED_USERS.has(cleanKey(message.author.userid || message.author.id))) {
			throw new ChatError($T('ACCESS_DENIED'));
		}
		if (originalCommand === 'cs' && !checkPermissions('admin')) {
			throw new ChatError($T('ACCESS_DENIED'));
		}

		const sourceText = (message.content || arg || '').replace(/^[^\s]+\s*/, '').trim();
		const fallbackRoom = message.type === 'chat' ? message.target.id : DEFAULT_ROOM;
		await broadcastSpreadBody(ctx as unknown as DirectMessageContext, sourceText || (arg || '').trim(), fallbackRoom);
	},
};