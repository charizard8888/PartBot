import { ChatError } from '@/utils/chatError';

import type { NoTranslate, ToTranslate } from '@/i18n/types';
import type { PSCommand } from '@/types/chat';

const UNIVERSAL_CALC_URL = 'https://charizard8888.github.io/universal-damage-calc/';
const VANILLA_SPRITE_BASE = 'https://raw.githubusercontent.com/Autumnchi/coloured-box-sprites/refs/heads/main';

const DEX_DATA_SOURCES = {
	dexMin: 'https://raw.githubusercontent.com/charizard8888/Testing/main/dist/dex.min.json',
	movesJson: 'https://raw.githubusercontent.com/charizard8888/Testing/main/dist/moves.json',
	movesJsonl: 'https://raw.githubusercontent.com/charizard8888/Testing/main/dist/moves.jsonl',
	pokedexMain: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/pokedex-main.json',
	movesMain: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/moves-main.json',
	abilitiesMain: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/abilities-main.json',
	itemsMain: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/items-main.json',
	learnsetsMain: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/learnsets-main.json',
	inheritedLearnsetsMain:
		'https://raw.githubusercontent.com/charizard8888/Testing/main/data/inherited-learnsets-main.json',
	formatsDataMain: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/formats-data-main.json',
} as const;

type PetModsRank = 'regular' | 'prizewinner' | 'voice' | 'bot' | 'driver' | 'mod' | 'owner';

const RANK_WEIGHT: Record<PetModsRank, number> = {
	regular: 0,
	prizewinner: 1,
	voice: 2,
	bot: 3,
	driver: 4,
	mod: 5,
	owner: 6,
};

const PET_MODS_STAFF = {
	owners: new Set(['aquaticpanic', 'piikiki4', 'snaquaza', 'woo']),
	moderators: new Set(['emikatana', 'gekokeso', 'itstwoocold', 'merrydium', 'methridium', 'pechanerd', 'scoopapa']),
	drivers: new Set([
		'athenastrive9',
		'celeryyyy',
		'duom2',
		'holleon',
		'merrysquad',
		'minamisimp',
		'mrfootgod',
		'mrskeletongod',
		'mrstockinggod',
		'pqrdg',
		'retrosquad',
		'yvonneon',
		'yvspookeon',
		'zxgzxg',
	]),
	bots: new Set(['partbot', 'partprofessor', 'sinterklaas']),
	voices: new Set([
		'brotorterra',
		'charizard8888',
		'diemond35472',
		'earl',
		'gluke',
		'iforgetwhyimhere',
		'jumpheart',
		'ludicrousity',
		'mimik909',
		'mintlyfresh',
		'mossysandwich',
		'snowpiranhaplant',
		'toxicariados',
	]),
	prizeWinners: new Set(['mafumafusimp', 'shadepied', 'wiiiu']),
} as const;

const ALL_TYPES = [
	'Normal',
	'Fire',
	'Water',
	'Electric',
	'Grass',
	'Ice',
	'Fighting',
	'Poison',
	'Ground',
	'Flying',
	'Psychic',
	'Bug',
	'Rock',
	'Ghost',
	'Dragon',
	'Dark',
	'Steel',
	'Fairy',
] as const;

type PokeType = (typeof ALL_TYPES)[number];
type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
type WeatherType = 'none' | 'sun' | 'rain' | 'sand' | 'snow';

interface StatsObj {
	hp: number;
	atk: number;
	def: number;
	spa: number;
	spd: number;
	spe: number;
}

interface CalcMonEntry {
	id: string;
	name: string;
	types: PokeType[];
	abilities: string[];
	baseStats: StatsObj;
	tier?: string;
	learnset: Set<string>;
}

interface CalcMoveEntry {
	id: string;
	name: string;
	type: PokeType;
	category: 'Physical' | 'Special' | 'Status';
	basePower: number;
	sheerForce?: boolean;
	desc?: string;
}

interface AbilityEntry {
	id: string;
	name: string;
	desc: string;
}

interface ItemEntry {
	id: string;
	name: string;
	desc: string;
}

interface FormatDataEntry {
	tier?: string;
	doublesTier?: string;
	isNonstandard?: string | boolean;
}

interface ModCalcPool {
	label: string;
	folderSlug: string;
	mons: Map<string, CalcMonEntry>;
	moves: Map<string, CalcMoveEntry>;
	spritesFront: Map<string, string>;
}

interface ParsedSideSpec {
	evs: StatsObj;
	natures: Record<StatKey, number>;
	boosts: Partial<Record<'atk' | 'def' | 'spa' | 'spd' | 'spe', number>>;
	item: string;
	ability: string;
	monName: string;
	moveName?: string;
	moveMatchedInDex: boolean;
}

interface FieldConditions {
	weather: WeatherType;
	reflect: boolean;
	lightScreen: boolean;
	auroraVeil: boolean;
}

interface RawDexRecord {
	id?: string;
	name?: string;
	n?: string;
	types?: string[];
	type?: string;
	t?: string | string[];
	abilities?: Record<string, string> | string[] | string;
	a?: Record<string, string> | string[] | string;
	baseStats?: Record<string, unknown> | number[] | string;
	s?: Record<string, unknown> | number[] | string;
	stats?: Record<string, unknown> | number[] | string;
	bs?: Record<string, unknown> | number[] | string | null;
	category?: string;
	cat?: string;
	c?: string;
	basePower?: number;
	bp?: number;
	shortDesc?: string;
	desc?: string;
	sd?: string;
	d?: string;
	flags?: Record<string, unknown>;
	tier?: string;
	doublesTier?: string;
	isNonstandard?: string | boolean;
	learnset?: Record<string, unknown> | string[];
}

interface RawModRecord {
	mons?: Record<string, RawDexRecord>;
	sdMons?: Record<string, RawDexRecord>;
	pokedex?: Record<string, RawDexRecord>;
	dex?: Record<string, RawDexRecord>;
	moves?: Record<string, RawDexRecord>;
	dmMoves?: Record<string, RawDexRecord>;
	spritesFront?: Record<string, unknown>;
}

interface RawDexMinPayload {
	sdMons?: Record<string, RawDexRecord>;
	mons?: Record<string, RawDexRecord>;
	dmMoves?: Record<string, RawDexRecord>;
	moves?: Record<string, RawDexRecord>;
	spritesFront?: Record<string, unknown>;
	mods?: Record<string, RawModRecord>;
}

interface DirectCalcContext {
	message?: {
		author?: { id?: string; userid?: string };
		content?: string;
		type?: string;
		target?: { id?: string; privateHTML?: (user: unknown, html: string) => void };
		reply?: (msg: NoTranslate) => void;
		replyHTML?: (html: string) => void;
		parent?: { send?: (msg: NoTranslate) => void };
	};
	client?: { send?: (msg: NoTranslate) => void };
}

const TYPE_MAP: Record<string, PokeType> = {
	normal: 'Normal',
	fire: 'Fire',
	water: 'Water',
	electric: 'Electric',
	grass: 'Grass',
	ice: 'Ice',
	fighting: 'Fighting',
	poison: 'Poison',
	ground: 'Ground',
	flying: 'Flying',
	psychic: 'Psychic',
	bug: 'Bug',
	rock: 'Rock',
	ghost: 'Ghost',
	dragon: 'Dragon',
	dark: 'Dark',
	steel: 'Steel',
	fairy: 'Fairy',
};

const CAT_MAP: Record<string, 'Physical' | 'Special' | 'Status'> = {
	physical: 'Physical',
	phys: 'Physical',
	special: 'Special',
	spec: 'Special',
	status: 'Status',
	stat: 'Status',
};

const CHART: Record<PokeType, Partial<Record<PokeType, number>>> = {
	Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
	Fire: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
	Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
	Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
	Grass: {
		Fire: 0.5,
		Water: 2,
		Grass: 0.5,
		Poison: 0.5,
		Ground: 2,
		Flying: 0.5,
		Bug: 0.5,
		Rock: 2,
		Dragon: 0.5,
		Steel: 0.5,
	},
	Ice: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
	Fighting: {
		Normal: 2,
		Ice: 2,
		Poison: 0.5,
		Flying: 0.5,
		Psychic: 0.5,
		Bug: 0.5,
		Rock: 2,
		Ghost: 0,
		Dark: 2,
		Steel: 2,
		Fairy: 0.5,
	},
	Poison: { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
	Ground: { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
	Flying: { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
	Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
	Bug: {
		Fire: 0.5,
		Grass: 2,
		Fighting: 0.5,
		Poison: 0.5,
		Flying: 0.5,
		Psychic: 2,
		Ghost: 0.5,
		Dark: 2,
		Steel: 0.5,
		Fairy: 0.5,
	},
	Rock: { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
	Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
	Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
	Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
	Steel: { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
	Fairy: { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

const KNOWN_ITEMS = [
	'Choice Band',
	'Choice Specs',
	'Choice Scarf',
	'Life Orb',
	'Expert Belt',
	'Leftovers',
	'Eviolite',
	'Assault Vest',
	'Heavy-Duty Boots',
	'Focus Sash',
	'Air Balloon',
	'Rocky Helmet',
	'Clear Amulet',
	'Covert Cloak',
];

const KNOWN_CALC_ABILITIES = [
	'Huge Power',
	'Pure Power',
	'Adaptability',
	'Technician',
	'Sheer Force',
	'Tough Claws',
	'Multiscale',
	'Shadow Shield',
	'Filter',
	'Solid Rock',
	'Prism Armor',
	'Levitate',
	'Intimidate',
	'Protosynthesis',
	'Quark Drive',
	'Sniper',
	'Stamina',
];

const toId = (s: unknown): string =>
	String(s || '')
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '');

const normalizeModKey = (raw: string): string =>
	toId(raw)
		.replace(/^(?:gen[1-9]|sv|ss|sm|oras)/, '')
		.replace(/(?:mod|v\d+)$/, '');

const escHtml = (s: unknown): string =>
	String(s || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

function toVanillaSpriteSlug(monName: string): string {
	return String(monName || '')
		.trim()
		.toLowerCase()
		.replace(/\s*\(([^)]+)\)\s*/g, '-$1')
		.replace(/[^a-z0-9-]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
}

function frontUrlToIconUrl(frontUrl: string): string {
	return frontUrl
		.replace(/\/sprites\/front\//i, '/sprites/icons/')
		.replace(/\/front\//i, '/icons/');
}

function createEmptyPool(label: string, folderSlug = ''): ModCalcPool {
	return {
		label,
		folderSlug,
		mons: new Map(),
		moves: new Map(),
		spritesFront: new Map(),
	};
}

function ingestSpritesFrontIntoPool(record: Record<string, unknown> | undefined, pool: ModCalcPool): void {
	if (!record || typeof record !== 'object') return;
	for (const [key, val] of Object.entries(record)) {
		const id = toId(key);
		if (!id) continue;
		let url = '';
		if (typeof val === 'string') {
			url = val.trim();
		} else if (Array.isArray(val)) {
			const found = val.find(u => typeof u === 'string' && u.trim().length > 0);
			if (typeof found === 'string') url = found.trim();
		} else if (val && typeof val === 'object') {
			const obj = val as Record<string, unknown>;
			for (const candidate of [obj.front, obj.url, obj.src, obj.icon, obj.icons]) {
				if (typeof candidate === 'string' && candidate.trim()) {
					url = candidate.trim();
					break;
				}
			}
		}
		if (url) {
			pool.spritesFront.set(id, url);
		}
	}
}

function resolveMonIconUrl(mon: CalcMonEntry, preferredPool?: ModCalcPool, poolLabel?: string): string {
	const nameId = toId(mon.name);
	const modFront =
		preferredPool?.spritesFront.get(mon.id) ||
		(nameId ? preferredPool?.spritesFront.get(nameId) : undefined) ||
		calcCache.basePool.spritesFront.get(mon.id) ||
		(nameId ? calcCache.basePool.spritesFront.get(nameId) : undefined);

	if (modFront) {
		return frontUrlToIconUrl(modFront);
	}

	const modFolder =
		preferredPool?.folderSlug ||
		(poolLabel && poolLabel.toLowerCase() !== 'base' ? toId(poolLabel) : '');
	if (modFolder) {
		return `https://raw.githubusercontent.com/scoopapa/DH2/refs/heads/main/data/mods/${modFolder}/sprites/icons/${mon.id || nameId}.png`;
	}

	return `${VANILLA_SPRITE_BASE}/${toVanillaSpriteSlug(mon.name)}.png`;
}

function pokemonIconHtml(mon: CalcMonEntry, preferredPool?: ModCalcPool, poolLabel?: string): string {
	const safeAlt = escHtml(mon.name);
	const src = escHtml(resolveMonIconUrl(mon, preferredPool, poolLabel));
	const fallback = escHtml(`${VANILLA_SPRITE_BASE}/${toVanillaSpriteSlug(mon.name)}.png`);
	return (
		`<img src="${src}" alt="${safeAlt}" height="30" width="40" ` +
		`style="vertical-align:middle;margin-right:3px;" ` +
		`onerror="if(this.dataset.fb){this.style.display='none';}else{this.dataset.fb='1';this.src='${fallback}';}">`
	);
}

function hasPetModsStaffPerm(rawUser: unknown, minRank: PetModsRank): boolean {
	const id =
		typeof rawUser === 'object' && rawUser !== null
			? toId((rawUser as { userid?: string; id?: string }).userid || (rawUser as { id?: string }).id)
			: toId(rawUser);

	let rank: PetModsRank = 'regular';
	if (id) {
		if (PET_MODS_STAFF.owners.has(id)) rank = 'owner';
		else if (PET_MODS_STAFF.moderators.has(id)) rank = 'mod';
		else if (PET_MODS_STAFF.drivers.has(id)) rank = 'driver';
		else if (PET_MODS_STAFF.bots.has(id)) rank = 'bot';
		else if (PET_MODS_STAFF.voices.has(id)) rank = 'voice';
		else if (PET_MODS_STAFF.prizeWinners.has(id)) rank = 'prizewinner';
	}
	return RANK_WEIGHT[rank] >= RANK_WEIGHT[minRank];
}

const calcCache = {
	loaded: false,
	loading: null as Promise<void> | null,
	basePool: createEmptyPool('Base'),
	modPools: new Map<string, ModCalcPool>(),
	uniqueModPools: [] as ModCalcPool[],
	abilities: new Map<string, AbilityEntry>(),
	items: new Map<string, ItemEntry>(),
	formatsData: new Map<string, FormatDataEntry>(),
	learnsets: new Map<string, Set<string>>(),
};

function formatModName(raw: string): string {
	const cleaned = String(raw || '')
		.trim()
		.replace(/^gen9/i, '');
	const id = toId(cleaned || raw);
	if (!id) return 'Base';
	return id.charAt(0).toUpperCase() + id.slice(1);
}

function formatProperName(raw: string): string {
	const cleaned = String(raw || '')
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replace(/[_-]+/g, ' ')
		.trim();
	if (!cleaned) return '';
	return cleaned
		.split(/\s+/)
		.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
		.join(' ');
}

function parseTypes(raw: RawDexRecord): PokeType[] {
	const arr = Array.isArray(raw.types)
		? raw.types
		: Array.isArray(raw.t)
			? raw.t
			: typeof raw.type === 'string'
				? raw.type.split('/')
				: typeof raw.t === 'string'
					? raw.t.split('/')
					: [];
	const out: PokeType[] = [];
	for (const x of arr) {
		const m = TYPE_MAP[toId(x)];
		if (m && !out.includes(m)) out.push(m);
	}
	return out;
}

function parseStats(raw: RawDexRecord): StatsObj | null {
	for (const src of [raw.s, raw.baseStats, raw.stats, raw.bs]) {
		if (!src || src === 'null') continue;
		if (Array.isArray(src) && src.length >= 6) {
			return {
				hp: Number(src[0]) || 0,
				atk: Number(src[1]) || 0,
				def: Number(src[2]) || 0,
				spa: Number(src[3]) || 0,
				spd: Number(src[4]) || 0,
				spe: Number(src[5]) || 0,
			};
		}
		if (typeof src === 'string') {
			const nums = src.match(/\d{1,3}/g)?.map(Number) || [];
			if (nums.length >= 6) {
				return {
					hp: nums[0],
					atk: nums[1],
					def: nums[2],
					spa: nums[3],
					spd: nums[4],
					spe: nums[5],
				};
			}
		}
		if (typeof src === 'object') {
			const obj = src as Record<string, unknown>;
			const pick = (...keys: string[]) => {
				for (const k of keys) {
					const hit = Object.entries(obj).find(([ok]) => toId(ok) === toId(k));
					if (hit && Number(hit[1]) > 0) return Number(hit[1]);
				}
				return 0;
			};
			const st = {
				hp: pick('hp'),
				atk: pick('atk', 'attack'),
				def: pick('def', 'defense'),
				spa: pick('spa', 'spatk'),
				spd: pick('spd', 'spdef'),
				spe: pick('spe', 'speed'),
			};
			if (st.hp || st.atk || st.def || st.spa || st.spd || st.spe) return st;
		}
	}
	return null;
}

function parseAbilities(raw: RawDexRecord): string[] {
	const src = raw.a ?? raw.abilities;
	if (typeof src === 'string')
		return src
			.split(/[,/]/)
			.map(s => s.trim())
			.filter(Boolean);
	if (Array.isArray(src)) return src.map(s => String(s || '').trim()).filter(Boolean);
	if (src && typeof src === 'object')
		return Object.values(src)
			.map(v => String(v || '').trim())
			.filter(Boolean);
	return [];
}

function ingestMonsIntoPool(record: Record<string, RawDexRecord> | undefined, pool: ModCalcPool): void {
	if (!record || typeof record !== 'object') return;
	for (const [k, v] of Object.entries(record)) {
		if (!v || typeof v !== 'object') continue;
		const id = toId(k);
		if (!id) continue;
		const name = String(v.name || v.n || formatProperName(k)).trim();
		const types = parseTypes(v);
		const baseStats = parseStats(v);
		if (!baseStats) continue;
		const existing = pool.mons.get(id);
		const entry: CalcMonEntry = {
			id,
			name: name || existing?.name || id,
			types: types.length ? types : existing?.types || ['Normal'],
			abilities: parseAbilities(v).length ? parseAbilities(v) : existing?.abilities || [],
			baseStats,
			tier: v.tier || existing?.tier,
			learnset: existing?.learnset || new Set<string>(),
		};
		pool.mons.set(id, entry);
		const nameId = toId(name);
		if (nameId && !pool.mons.has(nameId)) pool.mons.set(nameId, entry);
	}
}

function ingestMovesIntoPool(record: Record<string, RawDexRecord> | undefined, pool: ModCalcPool): void {
	if (!record || typeof record !== 'object') return;
	for (const [k, v] of Object.entries(record)) {
		if (!v || typeof v !== 'object') continue;
		const id = toId(v.id || k);
		if (!id) continue;
		const name = String(v.name || v.n || formatProperName(k)).trim();
		const rawType = Array.isArray(v.t) ? v.t[0] : v.type || (typeof v.t === 'string' ? v.t : '');
		const type = TYPE_MAP[toId(rawType || '')] || 'Normal';
		const category = CAT_MAP[toId(v.category || v.cat || v.c || '')] || 'Physical';
		const basePower = Number(v.basePower ?? v.bp ?? 0) || 0;
		const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
		const entry: CalcMoveEntry = {
			id,
			name,
			type,
			category,
			basePower,
			sheerForce: Boolean(v.flags?.sheerforce),
			desc,
		};
		pool.moves.set(id, entry);
		const nameId = toId(name);
		if (nameId && !pool.moves.has(nameId)) pool.moves.set(nameId, entry);
	}
}

function parseJsonlMoves(jsonlText: string): Record<string, RawDexRecord> {
	const out: Record<string, RawDexRecord> = {};
	for (const rawLine of jsonlText.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		try {
			const parsed = JSON.parse(line) as RawDexRecord;
			const key = toId(parsed.id || parsed.name);
			if (key && !out[key]) out[key] = parsed;
		} catch {
			// Skip malformed JSONL lines
		}
	}
	return out;
}

function ingestAbilitiesMap(record: Record<string, RawDexRecord> | null | undefined): void {
	if (!record || typeof record !== 'object') return;
	for (const [k, v] of Object.entries(record)) {
		if (!v || typeof v !== 'object') continue;
		const id = toId(v.id || k);
		if (!id) continue;
		const name = String(v.name || v.n || formatProperName(k)).trim();
		const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
		const entry: AbilityEntry = { id, name, desc };
		calcCache.abilities.set(id, entry);
		const nameId = toId(name);
		if (nameId && !calcCache.abilities.has(nameId)) calcCache.abilities.set(nameId, entry);
	}
}

function ingestItemsMap(record: Record<string, RawDexRecord> | null | undefined): void {
	if (!record || typeof record !== 'object') return;
	for (const [k, v] of Object.entries(record)) {
		if (!v || typeof v !== 'object') continue;
		const id = toId(v.id || k);
		if (!id) continue;
		const name = String(v.name || v.n || formatProperName(k)).trim();
		const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
		const entry: ItemEntry = { id, name, desc };
		calcCache.items.set(id, entry);
		const nameId = toId(name);
		if (nameId && !calcCache.items.has(nameId)) calcCache.items.set(nameId, entry);
	}
}

function ingestLearnsetsMap(record: Record<string, RawDexRecord> | null | undefined): void {
	if (!record || typeof record !== 'object') return;
	for (const [monKey, entry] of Object.entries(record)) {
		const monId = toId(monKey);
		if (!monId || !entry || typeof entry !== 'object') continue;
		const rawLearnset = entry.learnset;
		if (!rawLearnset) continue;
		const set = calcCache.learnsets.get(monId) || new Set<string>();
		if (Array.isArray(rawLearnset)) {
			for (const m of rawLearnset) {
				const mid = toId(m);
				if (mid) set.add(mid);
			}
		} else if (typeof rawLearnset === 'object') {
			for (const m of Object.keys(rawLearnset)) {
				const mid = toId(m);
				if (mid) set.add(mid);
			}
		}
		calcCache.learnsets.set(monId, set);
	}
}

function ingestFormatsDataMap(record: Record<string, FormatDataEntry> | null | undefined): void {
	if (!record || typeof record !== 'object') return;
	for (const [k, v] of Object.entries(record)) {
		if (!v || typeof v !== 'object') continue;
		const id = toId(k);
		if (!id) continue;
		calcCache.formatsData.set(id, v);
		const mon = calcCache.basePool.mons.get(id);
		if (mon && v.tier) mon.tier = v.tier;
	}
}

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
	try {
		const res = await fetch(url);
		if (!res.ok) return null;
		return (await res.json()) as T;
	} catch {
		return null;
	}
}

async function fetchTextSafe(url: string): Promise<string | null> {
	try {
		const res = await fetch(url);
		if (!res.ok) return null;
		return await res.text();
	} catch {
		return null;
	}
}

async function ensureCalcPools(): Promise<void> {
	if (calcCache.loaded) return;
	if (calcCache.loading) return calcCache.loading;

	calcCache.loading = (async () => {
		try {
			const [
				dexMin,
				movesJson,
				movesJsonlText,
				pokedexMain,
				movesMain,
				abilitiesMain,
				itemsMain,
				learnsetsMain,
				inheritedLearnsetsMain,
				formatsDataMain,
			] = await Promise.all([
				fetchJsonSafe<RawDexMinPayload>(DEX_DATA_SOURCES.dexMin),
				fetchJsonSafe<Record<string, RawDexRecord>>(DEX_DATA_SOURCES.movesJson),
				fetchTextSafe(DEX_DATA_SOURCES.movesJsonl),
				fetchJsonSafe<Record<string, RawDexRecord>>(DEX_DATA_SOURCES.pokedexMain),
				fetchJsonSafe<Record<string, RawDexRecord>>(DEX_DATA_SOURCES.movesMain),
				fetchJsonSafe<Record<string, RawDexRecord>>(DEX_DATA_SOURCES.abilitiesMain),
				fetchJsonSafe<Record<string, RawDexRecord>>(DEX_DATA_SOURCES.itemsMain),
				fetchJsonSafe<Record<string, RawDexRecord>>(DEX_DATA_SOURCES.learnsetsMain),
				fetchJsonSafe<Record<string, RawDexRecord>>(DEX_DATA_SOURCES.inheritedLearnsetsMain),
				fetchJsonSafe<Record<string, FormatDataEntry>>(DEX_DATA_SOURCES.formatsDataMain),
			]);

			calcCache.basePool = createEmptyPool('Base');
			calcCache.modPools.clear();
			calcCache.uniqueModPools = [];
			calcCache.abilities.clear();
			calcCache.items.clear();
			calcCache.formatsData.clear();
			calcCache.learnsets.clear();

			if (movesJsonlText) ingestMovesIntoPool(parseJsonlMoves(movesJsonlText), calcCache.basePool);
			if (movesJson) ingestMovesIntoPool(movesJson, calcCache.basePool);
			if (movesMain) ingestMovesIntoPool(movesMain, calcCache.basePool);

			if (dexMin && typeof dexMin === 'object') {
				ingestSpritesFrontIntoPool(dexMin.spritesFront, calcCache.basePool);
				ingestMonsIntoPool(dexMin.sdMons, calcCache.basePool);
				ingestMonsIntoPool(dexMin.mons, calcCache.basePool);
				ingestMovesIntoPool(dexMin.dmMoves, calcCache.basePool);
				ingestMovesIntoPool(dexMin.moves, calcCache.basePool);
			}
			if (pokedexMain) ingestMonsIntoPool(pokedexMain, calcCache.basePool);

			ingestAbilitiesMap(abilitiesMain);
			ingestItemsMap(itemsMain);
			ingestLearnsetsMap(inheritedLearnsetsMain);
			ingestLearnsetsMap(learnsetsMain);
			ingestFormatsDataMap(formatsDataMain);

			if (dexMin?.mods && typeof dexMin.mods === 'object') {
				for (const [modFolder, modObj] of Object.entries(dexMin.mods)) {
					if (!modObj || typeof modObj !== 'object') continue;
					const folderSlug = toId(modFolder);
					const pool = createEmptyPool(formatModName(modFolder), folderSlug);
					ingestSpritesFrontIntoPool(dexMin.spritesFront, pool);
					ingestSpritesFrontIntoPool(modObj.spritesFront, pool);
					ingestMonsIntoPool(modObj.mons, pool);
					ingestMonsIntoPool(modObj.sdMons, pool);
					ingestMonsIntoPool(modObj.pokedex, pool);
					ingestMonsIntoPool(modObj.dex, pool);
					ingestMovesIntoPool(modObj.dmMoves, pool);
					ingestMovesIntoPool(modObj.moves, pool);

					calcCache.uniqueModPools.push(pool);

					const aliases = new Set<string>([
						folderSlug,
						toId(modFolder.replace(/^gen9/i, '')),
						normalizeModKey(modFolder),
					]);
					for (const alias of aliases) {
						if (alias && !calcCache.modPools.has(alias)) {
							calcCache.modPools.set(alias, pool);
						}
					}
				}
			}

			calcCache.loaded = true;
		} finally {
			calcCache.loading = null;
		}
	})();

	return calcCache.loading;
}

function resolveCalcPool(modRaw?: string): ModCalcPool | undefined {
	const id = toId(modRaw || '');
	if (!id) return undefined;
	if (id === 'base') return calcCache.basePool;

	const direct =
		calcCache.modPools.get(id) ||
		calcCache.modPools.get(id.replace(/^gen9/, '')) ||
		calcCache.modPools.get(normalizeModKey(modRaw || ''));
	if (direct) return direct;

	const normTarget = normalizeModKey(modRaw || '');
	if (normTarget.length >= 3) {
		for (const pool of calcCache.uniqueModPools) {
			const poolNorm = normalizeModKey(pool.folderSlug || pool.label);
			if (poolNorm.includes(normTarget) || normTarget.includes(poolNorm)) {
				return pool;
			}
		}
	}
	return undefined;
}

function findCalcMon(nameOrId: string, preferredPool?: ModCalcPool): { mon: CalcMonEntry; poolLabel: string } | null {
	const id = toId(nameOrId);
	if (!id) return null;
	if (preferredPool?.mons.get(id)) return { mon: preferredPool.mons.get(id)!, poolLabel: preferredPool.label };
	if (calcCache.basePool.mons.get(id)) return { mon: calcCache.basePool.mons.get(id)!, poolLabel: 'Base' };
	for (const pool of calcCache.uniqueModPools) {
		const hit = pool.mons.get(id);
		if (hit) return { mon: hit, poolLabel: pool.label };
	}
	return null;
}

function findCalcMove(nameOrId: string, preferredPool?: ModCalcPool): CalcMoveEntry | null {
	const id = toId(nameOrId);
	if (!id) return null;
	if (preferredPool?.moves.get(id)) return preferredPool.moves.get(id)!;
	if (calcCache.basePool.moves.get(id)) return calcCache.basePool.moves.get(id)!;
	for (const pool of calcCache.uniqueModPools) {
		const hit = pool.moves.get(id);
		if (hit) return hit;
	}
	return null;
}

function extractFieldConditions(expr: string): { cleanExpr: string; field: FieldConditions } {
	let text = expr;
	let weather: WeatherType = 'none';
	let reflect = false;
	let lightScreen = false;
	let auroraVeil = false;

	const weatherMatch = text.match(
		/\b(?:in|under)\s+["']?(harsh\s*sunlight|sun|sunny\s*day|rain|rain\s*dance|sand|sandstorm|snow|hail)["']?\b/i
	);
	if (weatherMatch) {
		const w = toId(weatherMatch[1]);
		if (w.includes('sun')) weather = 'sun';
		else if (w.includes('rain')) weather = 'rain';
		else if (w.includes('sand')) weather = 'sand';
		else if (w.includes('snow') || w.includes('hail')) weather = 'snow';
		text = text.replace(weatherMatch[0], ' ');
	}

	if (/\b(?:through\s+)?reflect\b/i.test(text)) {
		reflect = true;
		text = text.replace(/\b(?:through\s+)?reflect\b/gi, ' ');
	}
	if (/\b(?:through\s+)?light\s*screen\b/i.test(text)) {
		lightScreen = true;
		text = text.replace(/\b(?:through\s+)?light\s*screen\b/gi, ' ');
	}
	if (/\b(?:through\s+)?aurora\s*veil\b/i.test(text)) {
		auroraVeil = true;
		text = text.replace(/\b(?:through\s+)?aurora\s*veil\b/gi, ' ');
	}

	return { cleanExpr: text.replace(/\s+/g, ' ').trim(), field: { weather, reflect, lightScreen, auroraVeil } };
}

function splitMonAndMove(
	rawText: string,
	preferredPool?: ModCalcPool
): { monName: string; moveName?: string; moveMatchedInDex: boolean } {
	const cleaned = rawText.replace(/\s+/g, ' ').trim();
	const tokens = cleaned.split(' ').filter(Boolean);
	if (tokens.length < 2) return { monName: cleaned, moveMatchedInDex: false };

	for (let len = Math.min(4, tokens.length - 1); len >= 1; len--) {
		const candidateMove = tokens.slice(-len).join(' ');
		const candidateMon = tokens.slice(0, -len).join(' ').trim();
		if (candidateMon && findCalcMove(candidateMove, preferredPool)) {
			return { monName: candidateMon, moveName: candidateMove, moveMatchedInDex: true };
		}
	}

	const tail = tokens[tokens.length - 1];
	const head = tokens.slice(0, -1).join(' ').trim();
	return { monName: head, moveName: tail, moveMatchedInDex: false };
}

function parseSideSpec(sideRaw: string, isAttacker: boolean, preferredPool?: ModCalcPool): ParsedSideSpec {
	let text = sideRaw.trim();
	const evs: StatsObj = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
	const natures: Record<StatKey, number> = { hp: 1, atk: 1, def: 1, spa: 1, spd: 1, spe: 1 };
	const boosts: Partial<Record<'atk' | 'def' | 'spa' | 'spd' | 'spe', number>> = {};

	const mapStatKey = (rawStat: string): StatKey | null => {
		const sId = toId(rawStat);
		if (sId === 'hp') return 'hp';
		if (sId === 'atk' || sId === 'attack') return 'atk';
		if (sId === 'def' || sId === 'defense') return 'def';
		if (sId === 'spa' || sId === 'spatk') return 'spa';
		if (sId === 'spd' || sId === 'spdef') return 'spd';
		if (sId === 'spe' || sId === 'speed') return 'spe';
		return null;
	};

	const evPattern = /(\d{1,3})\s*([+-])?\s*(hp|atk|attack|def|defense|spa|spatk|spd|spdef|spe|speed)([+-])?/gi;
	text = text.replace(evPattern, (_m, nStr, p1, statWord, p2) => {
		const key = mapStatKey(statWord);
		if (!key) return ' ';
		evs[key] = Math.min(252, Math.max(0, Number(nStr) || 0));
		const sign = p1 || p2 || '';
		if (key !== 'hp') {
			if (sign === '+') natures[key] = 1.1;
			else if (sign === '-') natures[key] = 0.9;
		}
		return ' ';
	});

	const stagePattern = /(?:^|\s)([+-][1-6])\s*(atk|attack|def|defense|spa|spatk|spd|spdef|spe|speed)?(?=\s|$)/gi;
	text = text.replace(stagePattern, (_m, stageStr, statWord) => {
		const stageVal = Number(stageStr) || 0;
		if (!statWord) {
			if (isAttacker) boosts.atk = stageVal;
			else boosts.def = stageVal;
			return ' ';
		}
		const key = mapStatKey(statWord);
		if (key && key !== 'hp') boosts[key] = stageVal;
		return ' ';
	});

	let item = '';
	for (const knownItem of KNOWN_ITEMS) {
		const rx = new RegExp(`\\b${knownItem.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
		if (rx.test(text)) {
			item = knownItem;
			text = text.replace(rx, ' ');
			break;
		}
	}
	if (!item) {
		const tokens = text.split(/\s+/).filter(Boolean);
		for (let len = 3; len >= 1; len--) {
			for (let i = 0; i <= tokens.length - len; i++) {
				const slice = tokens.slice(i, i + len).join(' ');
				const hit = calcCache.items.get(toId(slice));
				if (hit) {
					item = hit.name;
					tokens.splice(i, len);
					text = tokens.join(' ');
					len = 0;
					break;
				}
			}
		}
	}

	let ability = '';
	for (const knownAb of KNOWN_CALC_ABILITIES) {
		const rx = new RegExp(`\\b${knownAb.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
		if (rx.test(text)) {
			ability = knownAb;
			text = text.replace(rx, ' ');
			break;
		}
	}
	if (!ability) {
		const tokens = text.split(/\s+/).filter(Boolean);
		for (let len = 3; len >= 1; len--) {
			for (let i = 0; i <= tokens.length - len; i++) {
				const slice = tokens.slice(i, i + len).join(' ');
				const hit = calcCache.abilities.get(toId(slice));
				if (hit) {
					ability = hit.name;
					tokens.splice(i, len);
					text = tokens.join(' ');
					len = 0;
					break;
				}
			}
		}
	}

	text = text.replace(/\s+/g, ' ').trim();

	if (!isAttacker) {
		return {
			evs,
			natures,
			boosts,
			item,
			ability,
			monName: text,
			moveMatchedInDex: false,
		};
	}

	const split = splitMonAndMove(text, preferredPool);
	return {
		evs,
		natures,
		boosts,
		item,
		ability,
		monName: split.monName,
		moveName: split.moveName,
		moveMatchedInDex: split.moveMatchedInDex,
	};
}

function formatSideSummary(
	spec: ParsedSideSpec,
	monName: string,
	relevantStatKeys: StatKey[],
	moveName?: string
): string {
	const parts: string[] = [];

	for (const key of ['atk', 'def', 'spa', 'spd', 'spe'] as const) {
		const stage = spec.boosts[key];
		if (stage !== undefined && stage !== 0) {
			const label =
				key === 'atk' ? 'Atk' : key === 'def' ? 'Def' : key === 'spa' ? 'SpA' : key === 'spd' ? 'SpD' : 'Spe';
			parts.push(`${stage > 0 ? `+${stage}` : stage} ${label}`);
		}
	}

	for (const key of relevantStatKeys) {
		const ev = spec.evs[key];
		const nat = spec.natures[key];
		const natSign = nat > 1 ? '+' : nat < 1 ? '-' : '';
		if (ev > 0 || natSign) {
			const label = key === 'hp' ? 'HP' : key === 'atk' ? 'Atk' : key === 'def' ? 'Def' : key === 'spa' ? 'SpA' : 'SpD';
			parts.push(`${ev}${natSign} ${label}`);
		}
	}

	if (spec.item) parts.push(spec.item);
	if (spec.ability) parts.push(spec.ability);
	parts.push(monName);
	if (moveName) parts.push(moveName);

	return parts.join(' ');
}

function applyStageBoost(stat: number, stage = 0): number {
	const clamped = Math.max(-6, Math.min(6, stage));
	if (clamped > 0) return Math.floor((stat * (2 + clamped)) / 2);
	if (clamped < 0) return Math.floor((stat * 2) / (2 - clamped));
	return stat;
}

function calcStat(base: number, ev: number, natureMult: number, isHp: boolean, level = 100): number {
	const safeBase = Math.max(1, base || 50);
	if (isHp) {
		if (safeBase === 1) return 1;
		return Math.floor(((2 * safeBase + 31 + Math.floor(ev / 4)) * level) / 100) + level + 10;
	}
	const raw = Math.floor(((2 * safeBase + 31 + Math.floor(ev / 4)) * level) / 100) + 5;
	return Math.floor(raw * natureMult);
}

function getTypeEffectiveness(moveType: PokeType, defTypes: PokeType[]): number {
	let mult = 1;
	for (const dt of defTypes) {
		const factor = CHART[moveType]?.[dt];
		mult *= factor !== undefined ? factor : 1;
	}
	return mult;
}

function describeKo(minDmg: number, maxDmg: number, defHp: number): string {
	if (maxDmg <= 0) return 'does no damage';
	if (minDmg >= defHp) return 'guaranteed OHKO';
	if (maxDmg >= defHp) return 'possible OHKO';
	if (minDmg * 2 >= defHp) return 'guaranteed 2HKO';
	if (maxDmg * 2 >= defHp) return 'possible 2HKO';
	if (minDmg * 3 >= defHp) return 'guaranteed 3HKO';
	if (maxDmg * 3 >= defHp) return 'possible 3HKO';
	const maxHits = Math.ceil(defHp / maxDmg);
	return `${maxHits}HKO`;
}

async function resolveCalcHtml(rawInput: string): Promise<string> {
	const trimmed = String(rawInput || '').trim();
	if (!trimmed) {
		throw new ChatError(
			`Usage: -pcalc [modname,] <atk spec + move> vs <def spec> (${UNIVERSAL_CALC_URL})` as ToTranslate
		);
	}

	await ensureCalcPools();

	if (toId(trimmed) === 'mods') {
		const names = calcCache.uniqueModPools.map(p => p.folderSlug || p.label).sort();
		return `<div class="notice"><b>Loaded Mods (${names.length}):</b> ${escHtml(names.join(', ') || 'None')}</div>`;
	}

	const commaIdx = trimmed.indexOf(',');
	let preferredPool: ModCalcPool | undefined;
	let exprPart = trimmed;

	if (commaIdx !== -1) {
		const candidateMod = trimmed.slice(0, commaIdx).trim();
		const foundPool = resolveCalcPool(candidateMod);
		if (foundPool) {
			preferredPool = foundPool;
			exprPart = trimmed.slice(commaIdx + 1).trim();
		} else {
			const available = calcCache.uniqueModPools
				.map(p => p.folderSlug || p.label)
				.slice(0, 12)
				.join(', ');
			throw new ChatError(
				`Mod "${candidateMod}" not found in Universal Damage Calc data.${available ? ` Loaded mods: ${available}` : ''}` as ToTranslate
			);
		}
	}

	const { cleanExpr, field } = extractFieldConditions(exprPart);

	const vsSplit = cleanExpr.split(/\s+vs\.?\s+/i);
	if (vsSplit.length < 2) {
		throw new ChatError(
			'Please separate attacker and defender using "vs" (e.g., -pcalc 252+ Atk Life Orb Huge Power Charizard Fire Punch vs 252 HP / 252+ Def Ferrothorn).' as ToTranslate
		);
	}

	const atkSpec = parseSideSpec(vsSplit[0], true, preferredPool);
	const defSpec = parseSideSpec(vsSplit[1], false, preferredPool);

	let atkFound = findCalcMon(atkSpec.monName, preferredPool);
	let effectiveMoveName = atkSpec.moveName;
	if (!atkFound && atkSpec.moveName && !atkSpec.moveMatchedInDex) {
		const combinedName = `${atkSpec.monName} ${atkSpec.moveName}`.trim();
		const retry = findCalcMon(combinedName, preferredPool);
		if (retry) {
			atkFound = retry;
			effectiveMoveName = undefined;
		}
	}
	if (!atkFound) {
		throw new ChatError(`Attacker Pokémon "${atkSpec.monName}" not found.` as ToTranslate);
	}

	const defFound = findCalcMon(defSpec.monName, preferredPool);
	if (!defFound) {
		throw new ChatError(`Defender Pokémon "${defSpec.monName}" not found.` as ToTranslate);
	}

	if (!effectiveMoveName) {
		throw new ChatError('Please specify a move for the attacker (e.g., Fire Punch).' as ToTranslate);
	}

	const matchedMove = findCalcMove(effectiveMoveName, preferredPool);
	const moveEntry: CalcMoveEntry = matchedMove
		? {
				...matchedMove,
				basePower: matchedMove.basePower > 0 ? matchedMove.basePower : 80,
			}
		: {
				id: toId(effectiveMoveName),
				name: formatProperName(effectiveMoveName),
				type: atkFound.mon.types[0] || 'Normal',
				category: 'Physical',
				basePower: 80,
			};

	const isSpecial = moveEntry.category === 'Special';
	const atkAbility = atkSpec.ability || atkFound.mon.abilities[0] || '';
	const defAbility = defSpec.ability || defFound.mon.abilities[0] || '';

	const atkStatKey: StatKey = isSpecial ? 'spa' : 'atk';
	const defStatKey: StatKey = isSpecial ? 'spd' : 'def';

	let atkStat = calcStat(
		atkFound.mon.baseStats[atkStatKey],
		atkSpec.evs[atkStatKey],
		atkSpec.natures[atkStatKey],
		false
	);
	atkStat = applyStageBoost(atkStat, atkSpec.boosts[atkStatKey]);

	const defHp = calcStat(defFound.mon.baseStats.hp, defSpec.evs.hp, defSpec.natures.hp, true);
	let defStat = calcStat(
		defFound.mon.baseStats[defStatKey],
		defSpec.evs[defStatKey],
		defSpec.natures[defStatKey],
		false
	);
	defStat = applyStageBoost(defStat, defSpec.boosts[defStatKey]);

	if (!isSpecial && /huge power|pure power/i.test(atkAbility)) {
		atkStat *= 2;
	}
	if (!isSpecial && /choice band/i.test(atkSpec.item)) {
		atkStat = Math.floor(atkStat * 1.5);
	}
	if (isSpecial && /choice specs/i.test(atkSpec.item)) {
		atkStat = Math.floor(atkStat * 1.5);
	}
	if (isSpecial && /assault vest/i.test(defSpec.item)) {
		defStat = Math.floor(defStat * 1.5);
	}
	if (/eviolite/i.test(defSpec.item)) {
		defStat = Math.floor(defStat * 1.5);
	}

	let bp = moveEntry.basePower;
	if (/technician/i.test(atkAbility) && bp > 0 && bp <= 60) {
		bp = Math.floor(bp * 1.5);
	}
	if (/tough claws/i.test(atkAbility) && bp > 0) {
		bp = Math.floor(bp * 1.3);
	}

	let weatherMult = 1;
	if (field.weather === 'sun') {
		if (moveEntry.type === 'Fire') weatherMult = 1.5;
		else if (moveEntry.type === 'Water') weatherMult = 0.5;
	} else if (field.weather === 'rain') {
		if (moveEntry.type === 'Water') weatherMult = 1.5;
		else if (moveEntry.type === 'Fire') weatherMult = 0.5;
	}

	const stab = atkFound.mon.types.includes(moveEntry.type) ? (/adaptability/i.test(atkAbility) ? 2 : 1.5) : 1;
	const eff = getTypeEffectiveness(moveEntry.type, defFound.mon.types);

	let itemMult = 1;
	if (/life orb/i.test(atkSpec.item)) itemMult = 1.3;
	else if (/expert belt/i.test(atkSpec.item) && eff > 1) itemMult = 1.2;

	let abilMult = 1;
	if (/multiscale|shadow shield/i.test(defAbility) && defSpec.evs.hp === 0) abilMult *= 0.5;
	if (/filter|solid rock|prism armor/i.test(defAbility) && eff > 1) abilMult *= 0.75;

	let screenMult = 1;
	if (!isSpecial && (field.reflect || field.auroraVeil)) screenMult *= 0.5;
	if (isSpecial && (field.lightScreen || field.auroraVeil)) screenMult *= 0.5;

	const baseDamage =
		eff === 0 || bp <= 0 || moveEntry.category === 'Status'
			? 0
			: Math.floor(Math.floor((Math.floor((2 * 100) / 5 + 2) * bp * atkStat) / Math.max(1, defStat)) / 50) + 2;

	const rolls: number[] = [];
	if (baseDamage > 0) {
		for (let r = 85; r <= 100; r++) {
			let d = Math.floor((baseDamage * r) / 100);
			if (weatherMult !== 1) d = Math.floor(d * weatherMult);
			if (stab > 1) d = Math.floor(d * stab);
			if (eff !== 1) d = Math.floor(d * eff);
			if (itemMult !== 1) d = Math.floor(d * itemMult);
			if (abilMult !== 1) d = Math.floor(d * abilMult);
			if (screenMult !== 1) d = Math.floor(d * screenMult);
			rolls.push(Math.max(1, d));
		}
	}

	const minDmg = rolls.length ? rolls[0] : 0;
	const maxDmg = rolls.length ? rolls[rolls.length - 1] : 0;
	const minPct = defHp > 0 ? ((minDmg / defHp) * 100).toFixed(1) : '0.0';
	const maxPct = defHp > 0 ? ((maxDmg / defHp) * 100).toFixed(1) : '0.0';
	const koText = describeKo(minDmg, maxDmg, defHp);

	const atkSummary = formatSideSummary(atkSpec, atkFound.mon.name, [atkStatKey]);
	const defSummary = formatSideSummary(defSpec, defFound.mon.name, ['hp', defStatKey]);

	const fieldTags: string[] = [];
	if (field.weather !== 'none') fieldTags.push(`in ${field.weather.charAt(0).toUpperCase() + field.weather.slice(1)}`);
	if (!isSpecial && field.reflect) fieldTags.push('through Reflect');
	if (isSpecial && field.lightScreen) fieldTags.push('through Light Screen');
	if (field.auroraVeil) fieldTags.push('through Aurora Veil');
	const fieldSuffix = fieldTags.length ? ` ${fieldTags.join(', ')}` : '';

	const headerHtml =
		`${pokemonIconHtml(atkFound.mon, preferredPool, atkFound.poolLabel)} vs ` +
		`${pokemonIconHtml(defFound.mon, preferredPool, defFound.poolLabel)} ` +
		`<span style="color:#686868;font-size:11px;">${escHtml(atkSummary)} ${escHtml(moveEntry.name)} vs. ${escHtml(defSummary)}${escHtml(fieldSuffix)} [${escHtml(preferredPool?.label || atkFound.poolLabel)}]</span>`;

	return (
		`<div class="notice" style="line-height:1.45;">` +
		`${headerHtml}<br>` +
		`<span><b>${minDmg} - ${maxDmg} (${minPct}% - ${maxPct}%)</b> &mdash; ${escHtml(koText)} ` +
		`<span style="color:#686868;font-size:11px;">(${escHtml(moveEntry.type)} / ${escHtml(moveEntry.category)} / ${bp} BP / ${eff}x)</span></span>` +
		`<a href="${UNIVERSAL_CALC_URL}" style="float:right;font-size:10.5px;color:#686868;text-decoration:none;">[Universal Damage Calc]</a>` +
		`<div style="clear:both;"></div>` +
		`</div>`
	);
}

function dispatchDirectCalc(ctx: DirectCalcContext, html: string): void {
	const msg = ctx.message;
	if (!msg) return;
	const targetUser = toId(msg.author?.userid || msg.author?.id || '');
	const sendRaw = (payload: NoTranslate) => {
		if (typeof ctx.client?.send === 'function') ctx.client.send(payload);
		else if (typeof msg.parent?.send === 'function') msg.parent.send(payload);
	};

	if (msg.type === 'chat' && msg.target?.id) {
		if (hasPetModsStaffPerm(msg.author, 'voice')) {
			sendRaw(`${msg.target.id}|/addhtmlbox ${html}` as NoTranslate);
		} else if (typeof msg.target.privateHTML === 'function' && msg.author) {
			msg.target.privateHTML(msg.author, html);
		} else if (targetUser) {
			sendRaw(`|/pminfobox ${targetUser}, ${html}` as NoTranslate);
		}
	} else if (targetUser) {
		sendRaw(`|/pminfobox ${targetUser}, ${html}` as NoTranslate);
	}
}

export async function tryHandleDirectPcalcMessage(ctx: DirectCalcContext): Promise<boolean> {
	const msg = ctx.message;
	if (!msg?.content) return false;
	const match = msg.content.trim().match(/^!(?:p)?calc(?:\s+([\s\S]+))?$/i);
	if (!match) return false;

	try {
		const html = await resolveCalcHtml((match[1] || '').trim());
		dispatchDirectCalc(ctx, html);
	} catch (err) {
		const errText = err instanceof Error ? err.message : String(err);
		msg.reply?.(errText as NoTranslate);
	}
	return true;
}

export const command: PSCommand = {
	name: 'pcalc',
	help: 'Runs Universal Damage Calc calculations for Pet Mods (e.g., -pcalc 252+ Atk Life Orb Huge Power Charizard Fire Punch vs 252 HP / 252+ Def Ferrothorn).',
	syntax: 'CMD [modname,] <attacker + move> vs <defender> [in <weather>] [through Reflect/Light Screen]',
	flags: { allowPMs: true },
	aliases: ['calc'],
	perms: 'regular',
	categories: ['utility'],
	async run({ arg, message, broadcastHTML }) {
		const html = await resolveCalcHtml((arg || '').trim());
		if (message.type === 'pm') {
			message.replyHTML(html);
			return;
		}
		if (hasPetModsStaffPerm(message.author, 'voice')) {
			message.sendHTML(html);
		} else {
			broadcastHTML(html, { perm: 'voice' });
		}
	},
};
