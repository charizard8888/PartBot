import { LivePSStuff } from '@/sentinel/live';
import { ChatError } from '@/utils/chatError';

import type { NoTranslate, ToTranslate } from '@/i18n/types';
import type { PSCommand } from '@/types/chat';

const DEX_SOURCES = {
	pokedex: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/pokedex-main.json',
	moves: 'https://raw.githubusercontent.com/charizard8888/Testing/main/data/moves-main.json',
	dexMin: 'https://raw.githubusercontent.com/charizard8888/Testing/main/dist/dex.min.json',
} as const;

const ALL_TYPES = [
	'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice',
	'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug',
	'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy',
] as const;

type PokeType = (typeof ALL_TYPES)[number];

interface StatsObj {
	hp: number;
	atk: number;
	def: number;
	spa: number;
	spd: number;
	spe: number;
}

interface MonData {
	id: string;
	name: string;
	types: PokeType[];
	abilities: Record<string, string>;
	baseStats: StatsObj;
	forme?: string;
	modFolder?: string;
	hasFrontSprite: boolean;
	learnset: Set<string>;
}

interface MoveData {
	id: string;
	name: string;
	type: PokeType;
	category: string;
	basePower: number;
	accuracy: boolean | number;
	pp: number;
	priority: number;
	gen?: number;
	desc: string;
	target: string;
	flags: Record<string, number | boolean>;
	zPower?: number;
	maxPower?: number;
}

interface AbilityData {
	id: string;
	name: string;
	desc: string;
}

interface ItemData {
	id: string;
	name: string;
	desc: string;
	spritenum?: number;
}

interface ModBucket {
	mons: Map<string, MonData>;
	moves: Map<string, MoveData>;
	abilities: Map<string, AbilityData>;
	items: Map<string, ItemData>;
	spritesFront: Set<string>;
	learnsets: Map<string, Set<string>>;
}

interface RawDexRecord {
	name?: string;
	n?: string;
	types?: string[];
	type?: string;
	t?: string | string[];
	abilities?: Record<string, string> | string[] | string;
	a?: Record<string, string> | string[] | string;
	ab?: Record<string, string> | string[] | string;
	ability?: Record<string, string> | string[] | string;
	ability0?: string;
	ability1?: string;
	ability2?: string;
	abilityH?: string;
	hiddenAbility?: string;
	baseStats?: Record<string, unknown> | number[] | string;
	s?: Record<string, unknown> | number[] | string;
	bs?: Record<string, unknown> | number[] | string | null;
	stats?: Record<string, unknown> | number[] | string;
	stat?: Record<string, unknown> | number[] | string;
	base_stats?: Record<string, unknown> | number[] | string;
	learnset?: Record<string, unknown> | string[];
	l?: Record<string, unknown> | string[];
	movePool?: string[];
	moves?: string[] | Record<string, unknown>;
	hp?: number;
	atk?: number;
	def?: number;
	spa?: number;
	spd?: number;
	spe?: number;
	forme?: string;
	category?: string;
	cat?: string;
	c?: string;
	basePower?: number;
	bp?: number;
	accuracy?: boolean | number;
	acc?: boolean | number;
	pp?: number;
	priority?: number;
	prio?: number;
	gen?: number;
	shortDesc?: string;
	desc?: string;
	d?: string;
	sd?: string;
	target?: string;
	flags?: Record<string, number | boolean>;
	zMove?: { basePower?: number };
	maxMove?: { basePower?: number };
	spritenum?: number;
}

interface RawModRecord {
	mons?: Record<string, RawDexRecord>;
	sdMons?: Record<string, RawDexRecord>;
	pokedex?: Record<string, RawDexRecord>;
	dex?: Record<string, RawDexRecord>;
	dmMoves?: Record<string, RawDexRecord>;
	moves?: Record<string, RawDexRecord>;
	abilities?: Record<string, RawDexRecord>;
	items?: Record<string, RawDexRecord>;
	spritesFront?: Record<string, unknown>;
	learnsets?: Record<string, Record<string, unknown> | string[]>;
	dmLearnsets?: Record<string, Record<string, unknown> | string[]>;
}

interface RawDexMin {
	sdMons?: Record<string, RawDexRecord>;
	mons?: Record<string, RawDexRecord>;
	pokedex?: Record<string, RawDexRecord>;
	dmMoves?: Record<string, RawDexRecord>;
	moves?: Record<string, RawDexRecord>;
	abilities?: Record<string, RawDexRecord>;
	items?: Record<string, RawDexRecord>;
	spritesFront?: Record<string, unknown>;
	learnsets?: Record<string, Record<string, unknown> | string[]>;
	dmLearnsets?: Record<string, Record<string, unknown> | string[]>;
	mods?: Record<string, RawModRecord>;
}

interface DirectDtContext {
	message?: {
		author?: { id?: string; userid?: string };
		content?: string;
		type?: string;
		target?: { id?: string; privateHTML?: (user: unknown, html: string) => void };
		reply?: (msg: NoTranslate) => void;
		replyHTML?: (html: string) => void;
		sendHTML?: (html: string) => void;
		parent?: { send?: (msg: NoTranslate) => void };
	};
	client?: { send?: (msg: NoTranslate) => void };
}

const TYPE_MAP: Record<string, PokeType> = {
	normal: 'Normal', fire: 'Fire', water: 'Water', electric: 'Electric', grass: 'Grass', ice: 'Ice',
	fighting: 'Fighting', poison: 'Poison', ground: 'Ground', flying: 'Flying', psychic: 'Psychic',
	bug: 'Bug', rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark', steel: 'Steel', fairy: 'Fairy',
};

const CAT_MAP: Record<string, string> = {
	physical: 'Physical', phys: 'Physical',
	special: 'Special', spec: 'Special',
	status: 'Status', stat: 'Status',
};

const TARGET_NAMES: Record<string, string> = {
	normal: 'One Adjacent Pokémon',
	adjacentAlly: 'One Adjacent Ally',
	adjacentAllyOrSelf: 'One Adjacent Ally or Self',
	adjacentFoe: 'One Adjacent Foe',
	all: 'All Pokémon',
	allAdjacent: 'All Adjacent Pokémon',
	allAdjacentFoes: 'All Adjacent Foes',
	allySide: "User's Side",
	allyTeam: "User's Team",
	any: 'Any Pokémon',
	foeSide: "Foe's Side",
	randomNormal: 'Random Adjacent Foe',
	scripted: 'Scripted / Counter',
	self: 'User',
};

const LOWER_WORDS = new Set(['of', 'the', 'and', 'in', 'on', 'to', 'a', 'an', 'for', 'with', 'by']);
const LONG_DESC_THRESHOLD = 95;

const pdtCache = {
	loaded: false,
	loading: null as Promise<void> | null,
	base: createEmptyBucket(),
	mods: new Map<string, ModBucket>(),
	modAliases: new Map<string, string>(),
};

function createEmptyBucket(): ModBucket {
	return {
		mons: new Map<string, MonData>(),
		moves: new Map<string, MoveData>(),
		abilities: new Map<string, AbilityData>(),
		items: new Map<string, ItemData>(),
		spritesFront: new Set<string>(),
		learnsets: new Map<string, Set<string>>(),
	};
}

const toId = (s: unknown): string => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const escHtml = (s: unknown): string =>
	String(s || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

const ICON_WIDTH = 32;
const ICON_HEIGHT = 14;

function formatDescHtml(desc: string, baseClass: string): string {
	const text = String(desc || '');
	if (text.length <= LONG_DESC_THRESHOLD) {
		return `<span class="col ${baseClass}">${escHtml(text)}</span>`;
	}
	const splitIdx = text.lastIndexOf(' ', LONG_DESC_THRESHOLD);
	const cut = splitIdx > 25 ? splitIdx : LONG_DESC_THRESHOLD;
	const firstLine = text.slice(0, cut).trim();
	const restLine = text.slice(cut).trim();
	const overflowStyle = 'display:block;width:100%;white-space:normal;overflow-wrap:break-word;margin-top:2px;';
	return (
		`<span class="col ${baseClass}">${escHtml(firstLine)}</span>` +
		`<span class="col ${baseClass}" style="${overflowStyle}">${escHtml(restLine)}</span>`
	);
}

function formatProperName(raw: string): string {
	const cleaned = String(raw || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
	if (!cleaned) return '';
	return cleaned
		.split(/\s+/)
		.map((word, idx) => {
			const lower = word.toLowerCase();
			if (lower === 'u-turn' || lower === 'uturn') return 'U-turn';
			if (lower === 'v-create' || lower === 'vcreate') return 'V-create';
			if (lower === 'will-o-wisp' || lower === 'willowisp') return 'Will-O-Wisp';
			if (lower === 'x-scissor' || lower === 'xscissor') return 'X-Scissor';
			if (idx > 0 && LOWER_WORDS.has(lower)) return lower;
			return lower.charAt(0).toUpperCase() + lower.slice(1);
		})
		.join(' ');
}

function formatModDisplayName(rawModFolder: string): string {
	const cleaned = String(rawModFolder || '').trim().replace(/^gen9/i, '');
	const key = toId(cleaned || rawModFolder);
	if (!key) return 'Base';
	return key.charAt(0).toUpperCase() + key.slice(1);
}

function typeIconHtml(type: PokeType, protocol = '//'): string {
	return (
		`<img src="${protocol}play.pokemonshowdown.com/sprites/types/${escHtml(type)}.png" ` +
		`alt="${escHtml(type)}" height="${ICON_HEIGHT}" width="${ICON_WIDTH}">`
	);
}

function catIconHtml(cat: string, protocol = '//'): string {
	return (
		`<img src="${protocol}play.pokemonshowdown.com/sprites/categories/${escHtml(cat)}.png" ` +
		`alt="${escHtml(cat)}" height="${ICON_HEIGHT}" width="${ICON_WIDTH}">`
	);
}

function parseTypesList(raw: RawDexRecord): PokeType[] {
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
	for (const item of arr) {
		const mapped = TYPE_MAP[toId(item)];
		if (mapped && !out.includes(mapped)) out.push(mapped);
	}
	return out;
}

function readStatNum(obj: Record<string, unknown>, keys: string[]): number {
	const lowerMap = new Map<string, unknown>();
	for (const [k, v] of Object.entries(obj)) {
		lowerMap.set(toId(k), v);
	}
	for (const key of keys) {
		const val = lowerMap.get(toId(key));
		const num = Number(val);
		if (Number.isFinite(num) && num > 0) return num;
	}
	return 0;
}

function hasAnyStats(stats: StatsObj): boolean {
	return stats.hp > 0 || stats.atk > 0 || stats.def > 0 || stats.spa > 0 || stats.spd > 0 || stats.spe > 0;
}

function parseBaseStats(raw: RawDexRecord): StatsObj {
	const candidates = [raw.s, raw.baseStats, raw.stats, raw.stat, raw.base_stats, raw.bs];
	for (const bs of candidates) {
		if (!bs || bs === 'null') continue;
		if (typeof bs === 'string') {
			const nums = bs.match(/\d{1,3}/g)?.map(Number) || [];
			if (nums.length >= 6) {
				return { hp: nums[0], atk: nums[1], def: nums[2], spa: nums[3], spd: nums[4], spe: nums[5] };
			}
		} else if (Array.isArray(bs) && bs.length >= 6) {
			return {
				hp: Number(bs[0]) || 0,
				atk: Number(bs[1]) || 0,
				def: Number(bs[2]) || 0,
				spa: Number(bs[3]) || 0,
				spd: Number(bs[4]) || 0,
				spe: Number(bs[5]) || 0,
			};
		} else if (typeof bs === 'object') {
			const obj = bs as Record<string, unknown>;
			const parsed: StatsObj = {
				hp: readStatNum(obj, ['hp', 'health']),
				atk: readStatNum(obj, ['atk', 'attack']),
				def: readStatNum(obj, ['def', 'defense', 'defence']),
				spa: readStatNum(obj, ['spa', 'spatk', 'specialattack', 'sp_atk']),
				spd: readStatNum(obj, ['spd', 'spdef', 'specialdefense', 'sp_def']),
				spe: readStatNum(obj, ['spe', 'speed']),
			};
			if (hasAnyStats(parsed)) return parsed;
		}
	}

	const topObj = raw as unknown as Record<string, unknown>;
	return {
		hp: readStatNum(topObj, ['hp', 'health']),
		atk: readStatNum(topObj, ['atk', 'attack']),
		def: readStatNum(topObj, ['def', 'defense', 'defence']),
		spa: readStatNum(topObj, ['spa', 'spatk', 'specialattack', 'sp_atk']),
		spd: readStatNum(topObj, ['spd', 'spdef', 'specialdefense', 'sp_def']),
		spe: readStatNum(topObj, ['spe', 'speed']),
	};
}

function parseAbilitiesRecord(raw: RawDexRecord): Record<string, string> {
	const out: Record<string, string> = {};
	const src = raw.a ?? raw.abilities ?? raw.ab ?? raw.ability;

	if (typeof src === 'string') {
		const list = src.split(/[,/]/).map(s => s.trim()).filter(Boolean);
		if (list[0]) out['0'] = list[0];
		if (list[1]) out['1'] = list[1];
		if (list[2]) out['H'] = list[2];
	} else if (Array.isArray(src)) {
		const list = src.map(s => String(s || '').trim()).filter(Boolean);
		if (list[0]) out['0'] = list[0];
		if (list[1]) out['1'] = list[1];
		if (list[2]) out['H'] = list[2];
	} else if (src && typeof src === 'object') {
		for (const [k, v] of Object.entries(src)) {
			if (typeof v !== 'string' || !v.trim()) continue;
			const val = v.trim();
			const normKey = k.trim().toUpperCase();
			if (normKey === '0' || normKey === '1') out[normKey] = val;
			else if (normKey === 'H' || normKey === 'HIDDEN' || normKey === '2') out['H'] = val;
			else if (normKey === 'S' || normKey === 'SPECIAL') out['S'] = val;
			else if (!out['0']) out['0'] = val;
			else if (!out['1']) out['1'] = val;
			else if (!out['H']) out['H'] = val;
		}
	}

	if (typeof raw.ability0 === 'string' && raw.ability0.trim() && !out['0']) out['0'] = raw.ability0.trim();
	if (typeof raw.ability1 === 'string' && raw.ability1.trim() && !out['1']) out['1'] = raw.ability1.trim();
	const hidden = raw.abilityH ?? raw.hiddenAbility ?? raw.ability2;
	if (typeof hidden === 'string' && hidden.trim() && !out['H']) out['H'] = hidden.trim();

	return out;
}

function extractLearnsetIds(raw: RawDexRecord): string[] {
	const ids: string[] = [];
	const pushId = (val: unknown) => {
		const id = toId(val);
		if (id && !ids.includes(id)) ids.push(id);
	};
	for (const src of [raw.learnset, raw.l, raw.movePool, raw.moves]) {
		if (!src) continue;
		if (Array.isArray(src)) {
			for (const m of src) pushId(m);
		} else if (typeof src === 'object') {
			for (const k of Object.keys(src)) pushId(k);
		}
	}
	return ids;
}

function ingestLearnsetsTable(
	table: Record<string, Record<string, unknown> | string[]> | undefined,
	bucket: ModBucket
): void {
	if (!table || typeof table !== 'object') return;
	for (const [monKey, moveSrc] of Object.entries(table)) {
		const monId = toId(monKey);
		if (!monId || !moveSrc) continue;
		const set = bucket.learnsets.get(monId) || new Set<string>();
		if (Array.isArray(moveSrc)) {
			for (const m of moveSrc) {
				const moveId = toId(m);
				if (moveId) set.add(moveId);
			}
		} else if (typeof moveSrc === 'object') {
			for (const mKey of Object.keys(moveSrc)) {
				const moveId = toId(mKey);
				if (moveId) set.add(moveId);
			}
		}
		bucket.learnsets.set(monId, set);
		const existingMon = bucket.mons.get(monId);
		if (existingMon) {
			for (const mId of set) existingMon.learnset.add(mId);
		}
	}
}

function defaultZPower(bp: number): number {
	if (bp <= 0) return 0;
	if (bp <= 55) return 100;
	if (bp <= 65) return 120;
	if (bp <= 75) return 140;
	if (bp <= 85) return 160;
	if (bp <= 95) return 175;
	if (bp <= 100) return 180;
	if (bp <= 110) return 185;
	if (bp <= 125) return 190;
	if (bp <= 130) return 195;
	return 200;
}

function defaultMaxPower(bp: number, type: PokeType): number {
	if (bp <= 0) return 0;
	if (type === 'Fighting' || type === 'Poison') {
		if (bp <= 40) return 70;
		if (bp <= 50) return 75;
		if (bp <= 60) return 80;
		if (bp <= 70) return 85;
		if (bp <= 100) return 90;
		if (bp <= 140) return 95;
		return 100;
	}
	if (bp <= 40) return 90;
	if (bp <= 50) return 100;
	if (bp <= 60) return 110;
	if (bp <= 70) return 120;
	if (bp <= 100) return 130;
	if (bp <= 140) return 140;
	return 150;
}

function ingestSpritesFront(record: Record<string, unknown> | undefined, bucket: ModBucket): void {
	if (!record || typeof record !== 'object') return;
	for (const [key, val] of Object.entries(record)) {
		const id = toId(key);
		if (!id) continue;
		const hasEntry =
			(Array.isArray(val) && val.some(u => typeof u === 'string' && u.trim().length > 0)) ||
			(typeof val === 'string' && val.trim().length > 0) ||
			Boolean(val && typeof val === 'object' && Object.keys(val).length > 0);
		if (hasEntry) bucket.spritesFront.add(id);
	}
}

function mergeMonData(existing: MonData | undefined, incoming: MonData): MonData {
	if (!existing) return incoming;
	const combinedLearnset = new Set<string>([...existing.learnset, ...incoming.learnset]);
	return {
		id: incoming.id || existing.id,
		name: incoming.name || existing.name,
		types: incoming.types.length ? incoming.types : existing.types,
		abilities: Object.keys(incoming.abilities).length ? incoming.abilities : existing.abilities,
		baseStats: hasAnyStats(incoming.baseStats) ? incoming.baseStats : existing.baseStats,
		forme: incoming.forme || existing.forme,
		modFolder: incoming.modFolder || existing.modFolder,
		hasFrontSprite: incoming.hasFrontSprite || existing.hasFrontSprite,
		learnset: combinedLearnset,
	};
}

function ingestMons(
	record: Record<string, RawDexRecord> | undefined,
	bucket: ModBucket,
	modFolder?: string
): void {
	if (!record || typeof record !== 'object') return;
	for (const [key, val] of Object.entries(record)) {
		if (!val || typeof val !== 'object') continue;
		const id = toId(key);
		if (!id) continue;
		const name = String(val.name || val.n || key).trim();
		const types = parseTypesList(val);
		const baseStats = parseBaseStats(val);
		const abilities = parseAbilitiesRecord(val);
		const learnset = new Set<string>(extractLearnsetIds(val));
		const bucketLearn = bucket.learnsets.get(id);
		if (bucketLearn) {
			for (const mId of bucketLearn) learnset.add(mId);
		}
		if (!types.length && !hasAnyStats(baseStats) && !Object.keys(abilities).length && !learnset.size) continue;

		const nameId = toId(name);
		const hasFrontSprite = bucket.spritesFront.has(id) || (nameId ? bucket.spritesFront.has(nameId) : false);

		const incoming: MonData = {
			id,
			name,
			types,
			abilities,
			baseStats,
			forme: val.forme,
			modFolder,
			hasFrontSprite,
			learnset,
		};
		const merged = mergeMonData(bucket.mons.get(id), incoming);
		bucket.mons.set(id, merged);
		if (nameId) {
			bucket.mons.set(nameId, mergeMonData(bucket.mons.get(nameId), merged));
		}
	}
}

function ingestMoves(record: Record<string, RawDexRecord> | undefined, bucket: ModBucket): void {
	if (!record || typeof record !== 'object') return;
	for (const [key, val] of Object.entries(record)) {
		if (!val || typeof val !== 'object') continue;
		const id = toId(key);
		if (!id) continue;
		const name = String(val.name || val.n || key).trim();
		const type = TYPE_MAP[toId(val.type || (typeof val.t === 'string' ? val.t : ''))] || 'Normal';
		const category = CAT_MAP[toId(val.category || val.cat || val.c || '')] || 'Status';
		const basePower = Number(val.basePower ?? val.bp ?? 0) || 0;
		const rawAcc = val.accuracy ?? val.acc;
		const accuracy = rawAcc === true ? true : typeof rawAcc === 'number' ? rawAcc : 100;
		const rawPp = Number(val.pp ?? 0) || 0;
		const pp = rawPp > 1 ? Math.floor(rawPp * 1.6) : rawPp;
		const priority = Number(val.priority ?? val.prio ?? 0) || 0;
		const desc = String(val.shortDesc || val.sd || val.desc || val.d || 'No description available.').trim();
		const target = String(val.target || 'normal');
		const flags = val.flags && typeof val.flags === 'object' ? val.flags : {};

		const move: MoveData = {
			id,
			name,
			type,
			category,
			basePower,
			accuracy,
			pp,
			priority,
			gen: typeof val.gen === 'number' ? val.gen : undefined,
			desc,
			target,
			flags,
			zPower: val.zMove?.basePower ?? defaultZPower(basePower),
			maxPower: val.maxMove?.basePower ?? defaultMaxPower(basePower, type),
		};
		bucket.moves.set(id, move);
		const nameId = toId(name);
		if (nameId && !bucket.moves.has(nameId)) bucket.moves.set(nameId, move);
	}
}

function ingestAbilities(record: Record<string, RawDexRecord> | undefined, bucket: ModBucket): void {
	if (!record || typeof record !== 'object') return;
	for (const [key, val] of Object.entries(record)) {
		if (!val || typeof val !== 'object') continue;
		const id = toId(key);
		if (!id) continue;
		const name = String(val.name || val.n || key).trim();
		const desc = String(val.shortDesc || val.sd || val.desc || val.d || 'No description available.').trim();
		const ability: AbilityData = { id, name, desc };
		bucket.abilities.set(id, ability);
		const nameId = toId(name);
		if (nameId && !bucket.abilities.has(nameId)) bucket.abilities.set(nameId, ability);
	}
}

function ingestItems(record: Record<string, RawDexRecord> | undefined, bucket: ModBucket): void {
	if (!record || typeof record !== 'object') return;
	for (const [key, val] of Object.entries(record)) {
		if (!val || typeof val !== 'object') continue;
		const id = toId(key);
		if (!id) continue;
		const name = String(val.name || val.n || key).trim();
		const desc = String(val.shortDesc || val.sd || val.desc || val.d || 'No description available.').trim();
		const item: ItemData = {
			id,
			name,
			desc,
			spritenum: typeof val.spritenum === 'number' ? val.spritenum : undefined,
		};
		bucket.items.set(id, item);
		const nameId = toId(name);
		if (nameId && !bucket.items.has(nameId)) bucket.items.set(nameId, item);
	}
}

async function ensurePdtDex(): Promise<void> {
	if (pdtCache.loaded) return;
	if (pdtCache.loading) return pdtCache.loading;

	pdtCache.loading = (async () => {
		try {
			const [rPoke, rMoves, rMin] = await Promise.allSettled([
				fetch(DEX_SOURCES.pokedex).then(r => (r.ok ? r.json() : null)),
				fetch(DEX_SOURCES.moves).then(r => (r.ok ? r.json() : null)),
				fetch(DEX_SOURCES.dexMin).then(r => (r.ok ? r.json() : null)),
			]);

			const pokedex = rPoke.status === 'fulfilled' ? (rPoke.value as Record<string, RawDexRecord> | null) : null;
			const moves = rMoves.status === 'fulfilled' ? (rMoves.value as Record<string, RawDexRecord> | null) : null;
			const dexMin = rMin.status === 'fulfilled' ? (rMin.value as RawDexMin | null) : null;

			pdtCache.base = createEmptyBucket();
			pdtCache.mods.clear();
			pdtCache.modAliases.clear();

			if (pokedex) ingestMons(pokedex, pdtCache.base);
			if (moves) ingestMoves(moves, pdtCache.base);

			if (dexMin && typeof dexMin === 'object') {
				ingestSpritesFront(dexMin.spritesFront, pdtCache.base);
				ingestLearnsetsTable(dexMin.learnsets, pdtCache.base);
				ingestLearnsetsTable(dexMin.dmLearnsets, pdtCache.base);
				ingestMons(dexMin.sdMons, pdtCache.base);
				ingestMons(dexMin.mons, pdtCache.base);
				ingestMons(dexMin.pokedex, pdtCache.base);
				ingestMoves(dexMin.dmMoves, pdtCache.base);
				ingestMoves(dexMin.moves, pdtCache.base);
				ingestAbilities(dexMin.abilities, pdtCache.base);
				ingestItems(dexMin.items, pdtCache.base);

				if (dexMin.mods && typeof dexMin.mods === 'object') {
					for (const [modFolder, modObj] of Object.entries(dexMin.mods)) {
						if (!modObj || typeof modObj !== 'object') continue;
						const modId = toId(modFolder);
						if (!modId) continue;
						const bucket = createEmptyBucket();
						ingestSpritesFront(dexMin.spritesFront, bucket);
						ingestSpritesFront(modObj.spritesFront, bucket);
						ingestLearnsetsTable(dexMin.learnsets, bucket);
						ingestLearnsetsTable(dexMin.dmLearnsets, bucket);
						ingestLearnsetsTable(modObj.learnsets, bucket);
						ingestLearnsetsTable(modObj.dmLearnsets, bucket);
						ingestMons(modObj.mons, bucket, modFolder);
						ingestMons(modObj.sdMons, bucket, modFolder);
						ingestMons(modObj.pokedex, bucket, modFolder);
						ingestMons(modObj.dex, bucket, modFolder);
						ingestMoves(modObj.dmMoves, bucket);
						ingestMoves(modObj.moves, bucket);
						ingestAbilities(modObj.abilities, bucket);
						ingestItems(modObj.items, bucket);
						pdtCache.mods.set(modId, bucket);
						pdtCache.modAliases.set(modId, modFolder);
					}
				}
			}

			pdtCache.loaded = true;
		} finally {
			pdtCache.loading = null;
		}
	})();

	return pdtCache.loading;
}

function resolveBucket(modRaw?: string): { bucket: ModBucket; modName?: string } {
	const modId = toId(modRaw || '');
	if (!modId) return { bucket: pdtCache.base };
	const bucket = pdtCache.mods.get(modId);
	if (!bucket) {
		const available = Array.from(pdtCache.modAliases.values()).slice(0, 15).join(', ');
		throw new ChatError(
			`Mod folder "${modRaw}" not found.${available ? ` Available mods: ${available}` : ''}` as ToTranslate
		);
	}
	return { bucket, modName: formatModDisplayName(pdtCache.modAliases.get(modId) || modRaw || modId) };
}

function findMon(queryId: string, preferredBucket?: ModBucket): MonData | null {
	if (preferredBucket?.mons.get(queryId)) return preferredBucket.mons.get(queryId)!;
	if (pdtCache.base.mons.get(queryId)) return pdtCache.base.mons.get(queryId)!;
	for (const bucket of pdtCache.mods.values()) {
		const hit = bucket.mons.get(queryId);
		if (hit) return hit;
	}
	return null;
}

function findMove(queryId: string, preferredBucket?: ModBucket): MoveData | null {
	if (preferredBucket?.moves.get(queryId)) return preferredBucket.moves.get(queryId)!;
	if (pdtCache.base.moves.get(queryId)) return pdtCache.base.moves.get(queryId)!;
	for (const bucket of pdtCache.mods.values()) {
		const hit = bucket.moves.get(queryId);
		if (hit) return hit;
	}
	return null;
}

function renderSpriteIcon(mon: MonData, bucket?: ModBucket): string {
	const nameId = toId(mon.name);
	const hasFront =
		mon.hasFrontSprite ||
		Boolean(bucket?.spritesFront.has(mon.id)) ||
		Boolean(nameId && bucket?.spritesFront.has(nameId)) ||
		pdtCache.base.spritesFront.has(mon.id) ||
		Boolean(nameId && pdtCache.base.spritesFront.has(nameId));

	if (hasFront && mon.modFolder) {
		const modSlug = toId(mon.modFolder);
		const trimmedMonName = toId(mon.name);
		const iconUrl =
			`https://raw.githubusercontent.com/scoopapa/DH2/refs/heads/main/data/mods/` +
			`${escHtml(modSlug)}/sprites/icons/${escHtml(trimmedMonName)}.png`;
		const style = `background: transparent url(&quot;${iconUrl}&quot;) no-repeat center center`;
		return `<span class="col iconcol"><span class="picon" style="${style}"></span></span>`;
	}

	const fallbackStyle =
		'background: transparent url(&quot;https://play.pokemonshowdown.com/sprites/pokemonicons-sheet.png?v16&quot;) ' +
		'no-repeat scroll -0px -0px';
	return `<span class="col iconcol"><span class="picon" style="${fallbackStyle}"></span></span>`;
}

function renderPokemonHtml(mon: MonData, bucket?: ModBucket): string {
	const modLabel = mon.modFolder ? formatModDisplayName(mon.modFolder) : 'Base';
	const typeImgs = mon.types.map(t => typeIconHtml(t, 'https://')).join('');

	const a0 = mon.abilities['0'] ? escHtml(mon.abilities['0']) : '';
	const a1 = mon.abilities['1'] ? escHtml(mon.abilities['1']) : '';
	const aH = mon.abilities['H'] ? escHtml(mon.abilities['H']) : '';
	const aS = mon.abilities['S'] ? escHtml(mon.abilities['S']) : '';

	const hiddenText = aH ? `<em>${aH}</em>` : aS ? `<em>${aS}</em>` : '&nbsp;';
	const extraSpecialText = aH && aS ? `<br><em>${aS}</em>` : '';

	const twoAbilStyle =
		'width: 102px; min-width: 102px; max-width: 102px; overflow: hidden; ' +
		'text-overflow: ellipsis; white-space: nowrap;';
	const hiddenAbilStyle =
		'width: 94px; min-width: 94px; max-width: 94px; overflow: hidden; ' +
		'text-overflow: ellipsis; white-space: nowrap;';

	const twoAbilHtml = `<span class="col twoabilitycol" style="${twoAbilStyle}">${a0 || '&nbsp;'}${a1 ? `<br>${a1}` : ''}</span>`;
	const hiddenAbilHtml = `<span class="col abilitycol" style="${hiddenAbilStyle}">${hiddenText}${extraSpecialText}</span>`;

	const s = mon.baseStats;
	const bst = s.hp + s.atk + s.def + s.spa + s.spd + s.spe;

	const statRowHtml =
		`<span class="col statcol"><em>HP</em><br>${s.hp}</span> ` +
		`<span class="col statcol"><em>Atk</em><br>${s.atk}</span> ` +
		`<span class="col statcol"><em>Def</em><br>${s.def}</span> ` +
		`<span class="col statcol"><em>SpA</em><br>${s.spa}</span> ` +
		`<span class="col statcol"><em>SpD</em><br>${s.spd}</span> ` +
		`<span class="col statcol"><em>Spe</em><br>${s.spe}</span> ` +
		`<span class="col bstcol"><em>BST<br>${bst}</em></span> `;

	const numColStyle =
		'width: 90px; min-width: 90px; max-width: 90px; font-size: 9px; ' +
		'overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left;';
	const nameColStyle =
		'width: 132px; min-width: 132px; max-width: 132px; ' +
		'overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
	const typeColStyle = 'width: 72px; min-width: 72px; max-width: 72px; white-space: nowrap;';
	const abilGroupStyle = 'float: left; min-height: 26px; width: 196px; min-width: 196px; max-width: 196px;';

	return (
		`<div class="message"><ul class="utilichart"><li class="result">` +
		`<span class="col numcol" style="${numColStyle}">${escHtml(modLabel)}</span> ` +
		`${renderSpriteIcon(mon, bucket)} ` +
		`<span class="col pokemonnamecol" style="${nameColStyle}">${escHtml(mon.name)}</span> ` +
		`<span class="col typecol" style="${typeColStyle}">${typeImgs}</span> ` +
		`<span style="${abilGroupStyle}">${twoAbilHtml}${hiddenAbilHtml}</span>` +
		`<span style="float: left; min-height: 26px">${statRowHtml}</span>` +
		`</li><li style="clear: both"></li></ul></div>`
	);
}

function renderMoveHtml(move: MoveData): string {
	const powerText = move.basePower > 0 ? String(move.basePower) : '—';
	const accText = move.accuracy === true ? '—' : `${move.accuracy}%`;
	const ppText = move.pp > 0 ? String(move.pp) : '—';

	const metaParts: string[] = [`<font color="#686868">Priority:</font> ${move.priority}`];
	if (move.gen) metaParts.push(`<font color="#686868">Gen:</font> ${move.gen}`);
	if (move.flags.sheerforce || /secondary|chance/i.test(move.desc)) {
		metaParts.push('&#10003; Boosted by Sheer Force');
	}
	if (move.flags.contact) metaParts.push('&#10003; Contact');
	if (move.flags.defrost || /thaws user/i.test(move.desc)) metaParts.push('&#10003; Thaws user');
	if (move.flags.protect) metaParts.push('&#10003; Protect');
	if (move.flags.mirror) metaParts.push('&#10003; Mirror Move');
	if (move.zPower && move.zPower > 0) metaParts.push(`<font color="#686868">Z-Power:</font> ${move.zPower}`);
	if (move.maxPower && move.maxPower > 0) metaParts.push(`<font color="#686868">Dynamax Power:</font> ${move.maxPower}`);
	const targetLabel = TARGET_NAMES[move.target] || move.target;
	metaParts.push(`<font color="#686868">Target:</font> ${escHtml(targetLabel)}`);

	return (
		`<div class="notice"><ul class="utilichart"><li class="result">` +
		`<span class="col movenamecol">${escHtml(move.name)}</span> ` +
		`<span class="col typecol">${typeIconHtml(move.type)}${catIconHtml(move.category)}</span> ` +
		`<span class="col labelcol"><em>Power</em><br>${powerText}</span> ` +
		`<span class="col widelabelcol"><em>Accuracy</em><br>${accText}</span> ` +
		`<span class="col pplabelcol"><em>PP</em><br>${ppText}</span> ` +
		`${formatDescHtml(move.desc, 'movedesccol')} ` +
		`</li><li style="clear: both"></li></ul></div>` +
		`<div class="notice"><font size="1">${metaParts.join('&nbsp;|&#8287;&#8202;')}</font></div>`
	);
}

function renderAbilityHtml(ability: AbilityData): string {
	return (
		`<div class="notice"><ul class="utilichart"><li class="result">` +
		`<span class="col namecol">${escHtml(ability.name)}</span> ` +
		`${formatDescHtml(ability.desc, 'abilitydesccol')} ` +
		`</li><li style="clear: both"></li></ul></div>`
	);
}

function renderItemHtml(item: ItemData): string {
	const num = item.spritenum ?? 0;
	const top = Math.floor(num / 16) * 24;
	const left = (num % 16) * 24;
	const spriteStyle =
		`background: transparent url(&quot;https://play.pokemonshowdown.com/sprites/itemicons-sheet.png?v1&quot;) ` +
		`no-repeat scroll -${left}px -${top}px`;

	return (
		`<div class="notice"><ul class="utilichart"><li class="result">` +
		`<span class="col itemiconcol"><span class="itemicon" style="${spriteStyle}"></span></span> ` +
		`<span class="col namecol">${escHtml(item.name)}</span> ` +
		`${formatDescHtml(item.desc, 'itemdesccol')} ` +
		`</li><li style="clear: both"></li></ul></div>`
	);
}

function wrapSearchResultsHtml(summaryText: string, itemsHtml: string[]): string {
	const body = itemsHtml.join('');
	if (itemsHtml.length > 1) {
		return (
			`<div class="notice"><details>` +
			`<summary style="cursor:pointer;"><b>${escHtml(summaryText)} (${itemsHtml.length} results)</b></summary>` +
			`<div style="margin-top:4px;">${body}</div>` +
			`</details></div>`
		);
	}
	return `<div class="notice">${body}</div>`;
}

function lookupInBucket(queryId: string, bucket: ModBucket): string | null {
	const mon = bucket.mons.get(queryId);
	if (mon) return renderPokemonHtml(mon, bucket);

	const move = bucket.moves.get(queryId);
	if (move) return renderMoveHtml(move);

	const ability = bucket.abilities.get(queryId);
	if (ability) return renderAbilityHtml(ability);

	const item = bucket.items.get(queryId);
	if (item) return renderItemHtml(item);

	return null;
}

async function resolvePdtHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (!parts.length) {
		throw new ChatError('Usage: -pdt <pokemon/ability/item/move> [, modfoldername]' as ToTranslate);
	}

	const queryId = toId(parts[0]);
	const modInput = parts[1] ? toId(parts[1]) : '';
	if (!queryId) {
		throw new ChatError('Please provide a valid Pokémon, move, ability, or item name.' as ToTranslate);
	}

	await ensurePdtDex();

	if (modInput) {
		const { bucket: modBucket, modName } = resolveBucket(parts[1]);
		const modHit = lookupInBucket(queryId, modBucket);
		if (modHit) return modHit;

		const baseFallback = lookupInBucket(queryId, pdtCache.base);
		if (baseFallback) return baseFallback;

		throw new ChatError(
			`No Pokémon, move, ability, or item found for "${parts[0]}" in ${modName || parts[1]}.` as ToTranslate
		);
	}

	const baseHit = lookupInBucket(queryId, pdtCache.base);
	if (baseHit) return baseHit;

	for (const bucket of pdtCache.mods.values()) {
		const modHit = lookupInBucket(queryId, bucket);
		if (modHit) return modHit;
	}

	throw new ChatError(`No Pokémon, move, ability, or item found for "${parts[0]}".` as ToTranslate);
}

async function resolveMovepoolHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (!parts.length) {
		throw new ChatError('Usage: -pmovepool <pokemon> [, modname]' as ToTranslate);
	}

	const monId = toId(parts[0]);
	await ensurePdtDex();

	const { bucket: prefBucket } = parts[1] ? resolveBucket(parts[1]) : { bucket: undefined };
	const mon = findMon(monId, prefBucket);
	if (!mon) {
		throw new ChatError(`Pokémon "${parts[0]}" not found.` as ToTranslate);
	}

	const moveIds = new Set<string>([
		...mon.learnset,
		...(prefBucket?.learnsets.get(mon.id) || []),
		...(pdtCache.base.learnsets.get(mon.id) || []),
	]);
	if (!moveIds.size) {
		for (const b of pdtCache.mods.values()) {
			const mSet = b.learnsets.get(mon.id);
			if (mSet) {
				for (const mId of mSet) moveIds.add(mId);
			}
		}
	}

	const viable: string[] = [];
	const lessViable: string[] = [];
	const monTypes = new Set<PokeType>(mon.types);
	const isPhysicalBias = mon.baseStats.atk >= mon.baseStats.spa;

	for (const moveId of Array.from(moveIds).sort()) {
		const moveObj = findMove(moveId, prefBucket);
		const displayName = formatProperName(moveObj?.name || moveId);
		if (!displayName) continue;

		if (moveObj && moveObj.category !== 'Status') {
			const hasStab = monTypes.has(moveObj.type);
			const bp = moveObj.basePower || 0;
			const fitsStat =
				(moveObj.category === 'Physical' && isPhysicalBias) ||
				(moveObj.category === 'Special' && !isPhysicalBias);

			if ((hasStab && bp >= 60) || bp >= 75 || (fitsStat && bp >= 50)) {
				viable.push(displayName);
			} else {
				lessViable.push(displayName);
			}
		} else {
			lessViable.push(displayName);
		}
	}

	const sections: string[] = [];
	if (viable.length) {
		sections.push(`<div><b>Viable:</b> ${escHtml(viable.join(', '))}</div>`);
	}
	if (lessViable.length) {
		sections.push(`<div style="margin-top:4px;"><b>Less Viable:</b> ${escHtml(lessViable.join(', '))}</div>`);
	}

	const contentHtml = sections.length
		? sections.join('')
		: `<div>No learnset data found for ${escHtml(mon.name)}.</div>`;

	return (
		`<div class="notice"><details>` +
		`<summary style="cursor:pointer;"><b>${escHtml(mon.name)} Movepool (${moveIds.size} moves)</b></summary>` +
		`<div style="margin-top:4px;line-height:1.45;">${contentHtml}</div>` +
		`</details></div>`
	);
}

async function resolveMoveSearchHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (!parts.length) {
		throw new ChatError('Usage: -pms <search criteria> [, modname]' as ToTranslate);
	}

	await ensurePdtDex();
	const { bucket: prefBucket } = parts[1] ? resolveBucket(parts[1]) : { bucket: undefined };
	const criteriaTokens = parts[0].toLowerCase().split(/\s+/).filter(Boolean);

	const pool = new Map<string, MoveData>();
	for (const [k, v] of pdtCache.base.moves.entries()) pool.set(k, v);
	if (prefBucket) {
		for (const [k, v] of prefBucket.moves.entries()) pool.set(k, v);
	}

	const uniqueMoves = new Map<string, MoveData>();
	for (const m of pool.values()) {
		if (!uniqueMoves.has(m.id)) uniqueMoves.set(m.id, m);
	}

	const dataMatches: MoveData[] = [];
	const textMatches: MoveData[] = [];

	for (const move of uniqueMoves.values()) {
		const haystack = `${move.name} ${move.type} ${move.category} ${move.desc} ${move.target}`.toLowerCase();
		let isDataMatch = false;
		let isTextMatch = true;

		for (const tok of criteriaTokens) {
			const bpMatch = tok.match(/^bp([><=]+)(\d+)$/);
			if (bpMatch) {
				const val = Number(bpMatch[2]);
				const pass =
					bpMatch[1] === '>='
						? move.basePower >= val
						: bpMatch[1] === '<='
							? move.basePower <= val
							: bpMatch[1] === '>'
								? move.basePower > val
								: bpMatch[1] === '<'
									? move.basePower < val
									: move.basePower === val;
				if (!pass) isTextMatch = false;
				else isDataMatch = true;
				continue;
			}
			const flagMatch = tok.match(/^([a-z]+)$/);
			if (flagMatch && move.flags[flagMatch[1]]) {
				isDataMatch = true;
				continue;
			}
			if (move.type.toLowerCase() === tok || move.category.toLowerCase() === tok) {
				isDataMatch = true;
				continue;
			}
			if (!haystack.includes(tok)) {
				isTextMatch = false;
			}
		}

		if (isDataMatch && isTextMatch) dataMatches.push(move);
		else if (isTextMatch) textMatches.push(move);
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No moves found matching "${parts[0]}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Move Search: ${parts[0]}`, ordered.map(renderMoveHtml));
}

async function resolveDexSearchHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (!parts.length) {
		throw new ChatError('Usage: -pds <search criteria> [, modname]' as ToTranslate);
	}

	await ensurePdtDex();
	const { bucket: prefBucket } = parts[1] ? resolveBucket(parts[1]) : { bucket: undefined };
	const criteriaTokens = parts[0].toLowerCase().split(/\s+/).filter(Boolean);

	const sourceMap = prefBucket ? prefBucket.mons : pdtCache.base.mons;
	const uniqueMons = new Map<string, MonData>();
	for (const mon of sourceMap.values()) {
		if (!uniqueMons.has(mon.id)) uniqueMons.set(mon.id, mon);
	}
	if (!prefBucket) {
		for (const b of pdtCache.mods.values()) {
			for (const mon of b.mons.values()) {
				if (!uniqueMons.has(mon.id)) uniqueMons.set(mon.id, mon);
			}
		}
	}

	const dataMatches: Array<{ mon: MonData; bucket?: ModBucket }> = [];
	const textMatches: Array<{ mon: MonData; bucket?: ModBucket }> = [];

	for (const mon of uniqueMons.values()) {
		const abilText = Object.values(mon.abilities).join(' ').toLowerCase();
		const typeText = mon.types.join(' ').toLowerCase();
		const nameText = mon.name.toLowerCase();
		const bst =
			mon.baseStats.hp +
			mon.baseStats.atk +
			mon.baseStats.def +
			mon.baseStats.spa +
			mon.baseStats.spd +
			mon.baseStats.spe;

		let isDataMatch = false;
		let isTextMatch = true;

		for (const tok of criteriaTokens) {
			const statMatch = tok.match(/^(hp|atk|def|spa|spd|spe|bst)([><=]+)(\d+)$/);
			if (statMatch) {
				const statKey = statMatch[1] as keyof StatsObj | 'bst';
				const targetVal = Number(statMatch[3]);
				const actual = statKey === 'bst' ? bst : mon.baseStats[statKey];
				const pass =
					statMatch[2] === '>='
						? actual >= targetVal
						: statMatch[2] === '<='
							? actual <= targetVal
							: statMatch[2] === '>'
								? actual > targetVal
								: statMatch[2] === '<'
									? actual < targetVal
									: actual === targetVal;
				if (!pass) isTextMatch = false;
				else isDataMatch = true;
				continue;
			}
			if (mon.types.some(t => t.toLowerCase() === tok)) {
				isDataMatch = true;
				continue;
			}
			if (!nameText.includes(tok) && !typeText.includes(tok) && !abilText.includes(tok)) {
				isTextMatch = false;
			}
		}

		if (isDataMatch && isTextMatch) dataMatches.push({ mon, bucket: prefBucket });
		else if (isTextMatch) textMatches.push({ mon, bucket: prefBucket });
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No Pokémon found matching "${parts[0]}".` as ToTranslate);
	}

	const cards = ordered.map(item => renderPokemonHtml(item.mon, item.bucket));
	return wrapSearchResultsHtml(`Dex Search: ${parts[0]}`, cards);
}

async function resolveLearnHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (parts.length < 2) {
		throw new ChatError('Usage: -plearn <pokemonname>, <movename> [, modname]' as ToTranslate);
	}

	const monQueryId = toId(parts[0]);
	const moveQueryId = toId(parts[1]);
	await ensurePdtDex();

	const { bucket: prefBucket } = parts[2] ? resolveBucket(parts[2]) : { bucket: undefined };
	const mon = findMon(monQueryId, prefBucket);
	if (!mon) {
		throw new ChatError(`Pokémon "${parts[0]}" not found.` as ToTranslate);
	}

	const moveObj = findMove(moveQueryId, prefBucket);
	const moveDisplayName = formatProperName(moveObj?.name || parts[1]);

	const canLearn =
		mon.learnset.has(moveQueryId) ||
		Boolean(prefBucket?.learnsets.get(mon.id)?.has(moveQueryId)) ||
		Boolean(pdtCache.base.learnsets.get(mon.id)?.has(moveQueryId));

	const verdict = canLearn
		? `<b>${escHtml(mon.name)}</b> <span style="color:#2e7d32;"><b>can</b></span> learn <b>${escHtml(moveDisplayName)}</b>.`
		: `<b>${escHtml(mon.name)}</b> <span style="color:#c62828;"><b>cannot</b></span> learn <b>${escHtml(moveDisplayName)}</b>.`;

	return `<div class="notice">${verdict}</div>`;
}

async function resolveAbilitySearchHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (!parts.length) {
		throw new ChatError('Usage: -pas <ability search> [, modname]' as ToTranslate);
	}

	await ensurePdtDex();
	const { bucket: prefBucket } = parts[1] ? resolveBucket(parts[1]) : { bucket: undefined };
	const queryLower = parts[0].toLowerCase();
	const queryId = toId(parts[0]);

	const sourceMap = prefBucket ? prefBucket.abilities : pdtCache.base.abilities;
	const uniqueAbilities = new Map<string, AbilityData>();
	for (const ab of sourceMap.values()) {
		if (!uniqueAbilities.has(ab.id)) uniqueAbilities.set(ab.id, ab);
	}
	if (!prefBucket) {
		for (const b of pdtCache.mods.values()) {
			for (const ab of b.abilities.values()) {
				if (!uniqueAbilities.has(ab.id)) uniqueAbilities.set(ab.id, ab);
			}
		}
	}

	const dataMatches: AbilityData[] = [];
	const textMatches: AbilityData[] = [];
	for (const ab of uniqueAbilities.values()) {
		if (ab.name.toLowerCase() === queryLower || toId(ab.name) === queryId) {
			dataMatches.push(ab);
		} else if (ab.name.toLowerCase().includes(queryLower) || ab.desc.toLowerCase().includes(queryLower)) {
			textMatches.push(ab);
		}
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No abilities found matching "${parts[0]}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Ability Search: ${parts[0]}`, ordered.map(renderAbilityHtml));
}

async function resolveItemSearchHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (!parts.length) {
		throw new ChatError('Usage: -pis <item search> [, modname]' as ToTranslate);
	}

	await ensurePdtDex();
	const { bucket: prefBucket } = parts[1] ? resolveBucket(parts[1]) : { bucket: undefined };
	const queryLower = parts[0].toLowerCase();
	const queryId = toId(parts[0]);

	const sourceMap = prefBucket ? prefBucket.items : pdtCache.base.items;
	const uniqueItems = new Map<string, ItemData>();
	for (const it of sourceMap.values()) {
		if (!uniqueItems.has(it.id)) uniqueItems.set(it.id, it);
	}
	if (!prefBucket) {
		for (const b of pdtCache.mods.values()) {
			for (const it of b.items.values()) {
				if (!uniqueItems.has(it.id)) uniqueItems.set(it.id, it);
			}
		}
	}

	const dataMatches: ItemData[] = [];
	const textMatches: ItemData[] = [];
	for (const it of uniqueItems.values()) {
		if (it.name.toLowerCase() === queryLower || toId(it.name) === queryId) {
			dataMatches.push(it);
		} else if (it.name.toLowerCase().includes(queryLower) || it.desc.toLowerCase().includes(queryLower)) {
			textMatches.push(it);
		}
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No items found matching "${parts[0]}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Item Search: ${parts[0]}`, ordered.map(renderItemHtml));
}

function dispatchDirectHtml(ctx: DirectDtContext, html: string, cmdName: string): void {
	const msg = ctx.message;
	if (!msg) return;
	const targetUser = toId(msg.author?.userid || msg.author?.id || '');
	const sendRaw = (payload: NoTranslate) => {
		if (typeof ctx.client?.send === 'function') ctx.client.send(payload);
		else if (typeof msg.parent?.send === 'function') msg.parent.send(payload);
	};

	if (msg.type === 'chat' && msg.target?.id) {
		let canBroadcast = false;
		try {
			canBroadcast = LivePSStuff.commands.permissions('voice', [cmdName], msg as never);
		} catch {
			canBroadcast = false;
		}
		if (canBroadcast) {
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

export async function tryHandleDirectDtMessage(ctx: DirectDtContext): Promise<boolean> {
	const msg = ctx.message;
	if (!msg?.content) return false;

	const trimmed = msg.content.trim();
	const match = trimmed.match(/^!(dt|movepool|ms|ds|learn|as|is)(?:\s+([\s\S]+))?$/i);
	if (!match) return false;

	const trigger = match[1].toLowerCase();
	const argText = (match[2] || '').trim();

	try {
		let html = '';
		let cmdName = 'pdt';
		if (trigger === 'dt') {
			html = await resolvePdtHtml(argText);
			cmdName = 'pdt';
		} else if (trigger === 'movepool') {
			html = await resolveMovepoolHtml(argText);
			cmdName = 'pmovepool';
		} else if (trigger === 'ms') {
			html = await resolveMoveSearchHtml(argText);
			cmdName = 'pms';
		} else if (trigger === 'ds') {
			html = await resolveDexSearchHtml(argText);
			cmdName = 'pds';
		} else if (trigger === 'learn') {
			html = await resolveLearnHtml(argText);
			cmdName = 'plearn';
		} else if (trigger === 'as') {
			html = await resolveAbilitySearchHtml(argText);
			cmdName = 'pas';
		} else if (trigger === 'is') {
			html = await resolveItemSearchHtml(argText);
			cmdName = 'pis';
		}
		dispatchDirectHtml(ctx, html, cmdName);
	} catch (err) {
		const errText = err instanceof Error ? err.message : String(err);
		msg.reply?.(errText as NoTranslate);
	}
	return true;
}

export const command: PSCommand = {
	name: 'pdt',
	help: 'Displays Pokédex data (-pdt), movepools (-pmovepool), move search (-pms), dex search (-pds), learn checks (-plearn), ability search (-pas), and item search (-pis).',
	syntax: 'CMD <query> [, modfoldername]',
	flags: { allowPMs: true },
	aliases: ['dt', 'pmovepool', 'movepool', 'pms', 'ms', 'pds', 'ds', 'plearn', 'learn', 'pas', 'as', 'pis', 'is'],
	perms: 'regular',
	categories: ['utility'],
	async run({ arg, originalCommand, broadcastHTML }) {
		const sub = (originalCommand[0] || 'pdt').toLowerCase();
		const text = (arg || '').trim();
		let html = '';

		if (sub === 'pmovepool' || sub === 'movepool') {
			html = await resolveMovepoolHtml(text);
		} else if (sub === 'pms' || sub === 'ms') {
			html = await resolveMoveSearchHtml(text);
		} else if (sub === 'pds' || sub === 'ds') {
			html = await resolveDexSearchHtml(text);
		} else if (sub === 'plearn' || sub === 'learn') {
			html = await resolveLearnHtml(text);
		} else if (sub === 'pas' || sub === 'as') {
			html = await resolveAbilitySearchHtml(text);
		} else if (sub === 'pis' || sub === 'is') {
			html = await resolveItemSearchHtml(text);
		} else {
			html = await resolvePdtHtml(text);
		}

		broadcastHTML(html, { perm: 'voice' });
	},
};