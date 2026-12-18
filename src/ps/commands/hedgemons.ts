import { LivePSStuff } from '@/sentinel/live';
import { ChatError } from '@/utils/chatError';

import type { NoTranslate, ToTranslate } from '@/i18n/types';
import type { PSCommand } from '@/types/chat';

const HEDGEMONS_SHEET_URL_OR_ID =
	'https://docs.google.com/spreadsheets/d/19BfZgIlF9Z-nDgMFB4xbzSo_sDmsxJmZLyBXhl5X5RA/edit?gid=0#gid=0';

const SHEET_TABS = {
	fullIndex: 'Full Index',
	newAbilities: 'New Abilities',
	newMoves: 'New Moves',
	newItems: 'New Items',
	newStatuses: 'New Statuses',
} as const;

const BASE_DEX_SOURCES = {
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
	bst: number;
}

interface HedgeMon {
	id: string;
	name: string;
	types: PokeType[];
	ability1: string;
	ability2: string;
	hiddenAbility: string;
	stats: StatsObj;
	competitiveMoves: string[];
	fullMovepool: string[];
	genderRatio: string;
	nfe: string;
	weight: string;
	size: string;
	colour: string;
	firstAppearance: string;
	rawRow: Record<string, string>;
}

interface HedgeAbility {
	id: string;
	name: string;
	distribution: string;
	desc: string;
	isCustom: boolean;
	rawRow: Record<string, string>;
}

interface HedgeMove {
	id: string;
	name: string;
	type: PokeType;
	category: string;
	basePower: number;
	accuracy: boolean | number;
	pp: number;
	range: string;
	priority: number;
	otherProperties: string;
	sheerForce: boolean;
	distribution: string;
	desc: string;
	isCustom: boolean;
	rawRow: Record<string, string>;
}

interface HedgeItem {
	id: string;
	name: string;
	exclusive: string;
	desc: string;
	spritenum?: number;
	isCustom: boolean;
	rawRow: Record<string, string>;
}

interface HedgeStatus {
	id: string;
	name: string;
	volatile: string;
	origin: string;
	effect: string;
	rawRow: Record<string, string>;
}

interface DirectHedgeContext {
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

const LOWER_WORDS = new Set(['of', 'the', 'and', 'in', 'on', 'to', 'a', 'an', 'for', 'with', 'by']);

const hedgeCache = {
	loaded: false,
	loading: null as Promise<void> | null,
	mons: new Map<string, HedgeMon>(),
	customAbilities: new Map<string, HedgeAbility>(),
	allAbilities: new Map<string, HedgeAbility>(),
	customMoves: new Map<string, HedgeMove>(),
	allMoves: new Map<string, HedgeMove>(),
	customItems: new Map<string, HedgeItem>(),
	allItems: new Map<string, HedgeItem>(),
	statuses: new Map<string, HedgeStatus>(),
};

const toId = (s: unknown): string => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function cleanMonDisplayName(raw: string): string {
	return String(raw || '')
		.replace(/\s*\([^)]*\)/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

const escHtml = (s: unknown): string =>
	String(s || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

function formatDescHtml(desc: string, baseClass: string): string {
	const text = String(desc || '');
	const fontOverride =
		text.length > 135
			? ' font-size: 6.5pt;'
			: text.length > 85
				? ' font-size: 7.5pt;'
				: '';
	const descStyle =
		'float: left; width: auto; min-width: 0; max-width: 100%; ' +
		'overflow: hidden; text-overflow: ellipsis; white-space: nowrap;' +
		fontOverride;
	return `<span class="col ${baseClass}" style="${descStyle}">${escHtml(text)}</span>`;
}

function extractSpreadsheetId(urlOrId: string): string {
	const trimmed = String(urlOrId || '').trim();
	const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
	if (match) return match[1];
	return trimmed;
}

function buildSheetCsvUrl(sheetId: string, tabName: string): string {
	return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
}

function parseCsvRows(csvText: string): string[][] {
	const rows: string[][] = [];
	let currentRow: string[] = [];
	let currentCell = '';
	let inQuotes = false;

	const text = csvText.replace(/\r\n?/g, '\n');
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (inQuotes) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					currentCell += '"';
					i++;
				} else {
					inQuotes = false;
				}
			} else {
				currentCell += ch;
			}
		} else if (ch === '"') {
			inQuotes = true;
		} else if (ch === ',') {
			currentRow.push(currentCell.trim());
			currentCell = '';
		} else if (ch === '\n') {
			currentRow.push(currentCell.trim());
			if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
			currentRow = [];
			currentCell = '';
		} else {
			currentCell += ch;
		}
	}
	if (currentCell.length > 0 || currentRow.length > 0) {
		currentRow.push(currentCell.trim());
		if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
	}
	return rows;
}

function rowsToRecords(rows: string[][]): Array<Record<string, string>> {
	if (rows.length < 2) return [];
	const headers = rows[0].map(h => toId(h));
	const out: Array<Record<string, string>> = [];
	for (let r = 1; r < rows.length; r++) {
		const row = rows[r];
		const rec: Record<string, string> = {};
		for (let c = 0; c < headers.length; c++) {
			const key = headers[c];
			if (!key) continue;
			rec[key] = (row[c] ?? '').trim();
		}
		out.push(rec);
	}
	return out;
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

function splitMoveList(raw: string): string[] {
	return String(raw || '')
		.split(/[,;\n/|]+/)
		.map(s => s.trim())
		.filter(Boolean);
}

function parseBoolYes(val: string): boolean {
	const v = toId(val);
	return v === 'yes' || v === 'true' || v === 'y' || v === '1' || v === '✓';
}

function parseAccuracyCell(raw: string): boolean | number {
	const cleaned = String(raw || '').replace(/%/g, '').trim().toLowerCase();
	if (!cleaned || cleaned === '—' || cleaned === '-' || cleaned === 'true' || cleaned === 'nevermiss' || cleaned === '∞') {
		return true;
	}
	const num = Number(cleaned);
	return Number.isFinite(num) ? num : 100;
}

function typeIconHtml(type: PokeType, protocol = '//'): string {
	return (
		`<img src="${protocol}play.pokemonshowdown.com/sprites/types/${escHtml(type)}.png" ` +
		`alt="${escHtml(type)}" height="14" width="32">`
	);
}

function catIconHtml(cat: string, protocol = '//'): string {
	return (
		`<img src="${protocol}play.pokemonshowdown.com/sprites/categories/${escHtml(cat)}.png" ` +
		`alt="${escHtml(cat)}" height="14" width="32">`
	);
}

async function loadBaseFallbackData(): Promise<void> {
	const [rMoves, rMin] = await Promise.allSettled([
		fetch(BASE_DEX_SOURCES.moves).then(r => (r.ok ? r.json() : null)),
		fetch(BASE_DEX_SOURCES.dexMin).then(r => (r.ok ? r.json() : null)),
	]);

	const rawMoves = rMoves.status === 'fulfilled' ? (rMoves.value as Record<string, Record<string, unknown>> | null) : null;
	const dexMin = rMin.status === 'fulfilled' ? (rMin.value as Record<string, unknown> | null) : null;

	const ingestBaseMoves = (src: Record<string, Record<string, unknown>> | undefined) => {
		if (!src || typeof src !== 'object') return;
		for (const [k, v] of Object.entries(src)) {
			if (!v || typeof v !== 'object') continue;
			const id = toId(k);
			if (!id || hedgeCache.allMoves.has(id)) continue;
			const name = String(v.name || v.n || formatProperName(k)).trim();
			const type = TYPE_MAP[toId(v.type || (typeof v.t === 'string' ? v.t : ''))] || 'Normal';
			const category = CAT_MAP[toId(v.category || v.cat || v.c || '')] || 'Status';
			const basePower = Number(v.basePower ?? v.bp ?? 0) || 0;
			const rawAcc = v.accuracy ?? v.acc;
			const accuracy = rawAcc === true ? true : typeof rawAcc === 'number' ? rawAcc : 100;
			const rawPp = Number(v.pp ?? 0) || 0;
			const pp = rawPp > 1 ? Math.floor(rawPp * 1.6) : rawPp;
			const priority = Number(v.priority ?? v.prio ?? 0) || 0;
			const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
			const flags = (v.flags && typeof v.flags === 'object' ? v.flags : {}) as Record<string, unknown>;
			const move: HedgeMove = {
				id,
				name,
				type,
				category,
				basePower,
				accuracy,
				pp,
				range: String(v.target || 'One Adjacent Pokémon'),
				priority,
				otherProperties: flags.contact ? 'Contact' : '',
				sheerForce: Boolean(flags.sheerforce),
				distribution: '',
				desc,
				isCustom: false,
				rawRow: {},
			};
			hedgeCache.allMoves.set(id, move);
			const nameId = toId(name);
			if (nameId && !hedgeCache.allMoves.has(nameId)) hedgeCache.allMoves.set(nameId, move);
		}
	};

	if (rawMoves) ingestBaseMoves(rawMoves);
	if (dexMin && typeof dexMin === 'object') {
		ingestBaseMoves(dexMin.dmMoves as Record<string, Record<string, unknown>> | undefined);
		const abils = dexMin.abilities as Record<string, Record<string, unknown>> | undefined;
		if (abils && typeof abils === 'object') {
			for (const [k, v] of Object.entries(abils)) {
				const id = toId(k);
				if (!id || hedgeCache.allAbilities.has(id) || !v || typeof v !== 'object') continue;
				const name = String(v.name || v.n || formatProperName(k)).trim();
				const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
				const ab: HedgeAbility = { id, name, distribution: '', desc, isCustom: false, rawRow: {} };
				hedgeCache.allAbilities.set(id, ab);
				const nameId = toId(name);
				if (nameId && !hedgeCache.allAbilities.has(nameId)) hedgeCache.allAbilities.set(nameId, ab);
			}
		}
		const items = dexMin.items as Record<string, Record<string, unknown>> | undefined;
		if (items && typeof items === 'object') {
			for (const [k, v] of Object.entries(items)) {
				const id = toId(k);
				if (!id || hedgeCache.allItems.has(id) || !v || typeof v !== 'object') continue;
				const name = String(v.name || v.n || formatProperName(k)).trim();
				const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
				const it: HedgeItem = {
					id,
					name,
					exclusive: '',
					desc,
					spritenum: typeof v.spritenum === 'number' ? v.spritenum : undefined,
					isCustom: false,
					rawRow: {},
				};
				hedgeCache.allItems.set(id, it);
				const nameId = toId(name);
				if (nameId && !hedgeCache.allItems.has(nameId)) hedgeCache.allItems.set(nameId, it);
			}
		}
	}
}

async function fetchTabRecords(sheetId: string, tabName: string): Promise<Array<Record<string, string>>> {
	const url = buildSheetCsvUrl(sheetId, tabName);
	const res = await fetch(url);
	if (!res.ok) {
		throw new ChatError(`Failed to fetch Hedgemons tab "${tabName}" (HTTP ${res.status}).` as ToTranslate);
	}
	const text = await res.text();
	if (/<!doctype html/i.test(text.slice(0, 200))) {
		throw new ChatError(
			`Hedgemons Google Sheet is private or inaccessible. Set sharing to "Anyone with the link can view".` as ToTranslate
		);
	}
	return rowsToRecords(parseCsvRows(text));
}

async function ensureHedgemonsData(forceReload = false): Promise<void> {
	if (hedgeCache.loaded && !forceReload) return;
	if (hedgeCache.loading && !forceReload) return hedgeCache.loading;

	const sheetId = extractSpreadsheetId(HEDGEMONS_SHEET_URL_OR_ID);
	if (!sheetId || sheetId === 'PASTE_YOUR_GOOGLE_SHEET_URL_OR_ID_HERE') {
		throw new ChatError('Hedgemons Google Sheet link is not configured yet in src/ps/commands/hedgemons.ts.' as ToTranslate);
	}

	hedgeCache.loading = (async () => {
		try {
			const [fullIndexRows, abilRows, moveRows, itemRows, statusRows] = await Promise.all([
				fetchTabRecords(sheetId, SHEET_TABS.fullIndex),
				fetchTabRecords(sheetId, SHEET_TABS.newAbilities),
				fetchTabRecords(sheetId, SHEET_TABS.newMoves),
				fetchTabRecords(sheetId, SHEET_TABS.newItems),
				fetchTabRecords(sheetId, SHEET_TABS.newStatuses),
			]);

			hedgeCache.mons.clear();
			hedgeCache.customAbilities.clear();
			hedgeCache.allAbilities.clear();
			hedgeCache.customMoves.clear();
			hedgeCache.allMoves.clear();
			hedgeCache.customItems.clear();
			hedgeCache.allItems.clear();
			hedgeCache.statuses.clear();

			for (const row of fullIndexRows) {
				const rawName = row.pokmon || row.pokemon || '';
				const cleanName = cleanMonDisplayName(rawName);
				const id = toId(cleanName);
				if (!id) continue;

				const types: PokeType[] = [];
				const t1 = TYPE_MAP[toId(row.type1 || '')];
				const t2 = TYPE_MAP[toId(row.type2 || '')];
				if (t1) types.push(t1);
				if (t2 && !types.includes(t2)) types.push(t2);

				const hp = Number(row.hp) || 0;
				const atk = Number(row.attack || row.atk) || 0;
				const def = Number(row.defense || row.def) || 0;
				const spa = Number(row.spatk || row.spa) || 0;
				const spd = Number(row.spdef || row.spd) || 0;
				const spe = Number(row.speed || row.spe) || 0;
				const bst = Number(row.bst) || hp + atk + def + spa + spd + spe;

				const cleanedRow: Record<string, string> = { ...row };
				if (cleanedRow.pokmon) cleanedRow.pokmon = cleanName;
				if (cleanedRow.pokemon) cleanedRow.pokemon = cleanName;

				const mon: HedgeMon = {
					id,
					name: cleanName,
					types,
					ability1: (row.ability1 || '').trim(),
					ability2: (row.ability2 || '').trim(),
					hiddenAbility: (row.hiddenability || '').trim(),
					stats: { hp, atk, def, spa, spd, spe, bst },
					competitiveMoves: splitMoveList(row.competitivemoves || ''),
					fullMovepool: splitMoveList(row.fullmovepool || ''),
					genderRatio: (row.genderratio || '').trim(),
					nfe: (row.nfe || '').trim(),
					weight: (row.weight || '').trim(),
					size: (row.size || '').trim(),
					colour: (row.colour || row.color || '').trim(),
					firstAppearance: (row.firstappearance || '').trim(),
					rawRow: cleanedRow,
				};
				hedgeCache.mons.set(id, mon);
			}

			for (const row of abilRows) {
				const name = (row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				const ab: HedgeAbility = {
					id,
					name,
					distribution: (row.distribution || '').trim(),
					desc: (row.description || 'No description available.').trim(),
					isCustom: true,
					rawRow: row,
				};
				hedgeCache.customAbilities.set(id, ab);
				hedgeCache.allAbilities.set(id, ab);
			}

			for (const row of moveRows) {
				const name = (row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				const type = TYPE_MAP[toId(row.type || '')] || 'Normal';
				const category = CAT_MAP[toId(row.category || '')] || 'Status';
				const basePower = Number(row.power) || 0;
				const accuracy = parseAccuracyCell(row.accuracy || '');
				const pp = Number(row.pp) || 0;
				const priority = Number(row.priority) || 0;
				const mv: HedgeMove = {
					id,
					name,
					type,
					category,
					basePower,
					accuracy,
					pp,
					range: (row.range || 'One Adjacent Pokémon').trim(),
					priority,
					otherProperties: (row.otherproperties || '').trim(),
					sheerForce: parseBoolYes(row.boostedbysheerforce || ''),
					distribution: (row.distribution || '').trim(),
					desc: (row.effect || 'No effect listed.').trim(),
					isCustom: true,
					rawRow: row,
				};
				hedgeCache.customMoves.set(id, mv);
				hedgeCache.allMoves.set(id, mv);

				if (mv.distribution) {
					for (const distMon of splitMoveList(mv.distribution)) {
						const mon = hedgeCache.mons.get(toId(cleanMonDisplayName(distMon)));
						if (mon && !mon.fullMovepool.some(m => toId(m) === id)) {
							mon.fullMovepool.push(mv.name);
						}
					}
				}
			}

			for (const row of itemRows) {
				const name = (row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				const it: HedgeItem = {
					id,
					name,
					exclusive: (row.exclusive || '').trim(),
					desc: (row.description || 'No description available.').trim(),
					isCustom: true,
					rawRow: row,
				};
				hedgeCache.customItems.set(id, it);
				hedgeCache.allItems.set(id, it);
			}

			for (const row of statusRows) {
				const name = (row.newstatus || row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				hedgeCache.statuses.set(id, {
					id,
					name,
					volatile: (row.volatile || '').trim(),
					origin: (row.origin || '').trim(),
					effect: (row.effect || 'No effect listed.').trim(),
					rawRow: row,
				});
			}

			await loadBaseFallbackData();
			hedgeCache.loaded = true;
		} finally {
			hedgeCache.loading = null;
		}
	})();

	return hedgeCache.loading;
}

function buildCustomAbilitySpoilersHtml(mon: HedgeMon): string {
	const seenAbilIds = new Set<string>();
	const spoilers: string[] = [];

	for (const rawAbil of [mon.ability1, mon.ability2, mon.hiddenAbility]) {
		const abId = toId(rawAbil);
		if (!abId || seenAbilIds.has(abId)) continue;
		seenAbilIds.add(abId);

		const customAb = hedgeCache.customAbilities.get(abId);
		if (!customAb) continue;

		spoilers.push(
			`<div class="notice"><details>` +
			`<summary style="cursor:pointer;"><b>${escHtml(customAb.name)}</b></summary>` +
			`<div style="margin-top:4px;line-height:1.45;">${escHtml(customAb.desc)}</div>` +
			`</details></div>`
		);
	}

	return spoilers.join('');
}

function formatMovepoolEntryHtml(moveId: string, fallbackName: string): string {
	const moveObj = hedgeCache.allMoves.get(moveId);
	const displayName = escHtml(formatProperName(moveObj?.name || fallbackName));
	const isCustom = Boolean(moveObj?.isCustom || hedgeCache.customMoves.has(moveId));
	return isCustom ? `<b>${displayName}</b>` : displayName;
}

function buildCategorizedMovepoolHtml(mon: HedgeMon): string {
	const allMoveMap = new Map<string, string>();
	for (const m of [...mon.competitiveMoves, ...mon.fullMovepool]) {
		const id = toId(m);
		if (!id) continue;
		const moveObj = hedgeCache.allMoves.get(id);
		allMoveMap.set(id, formatProperName(moveObj?.name || m));
	}

	const isCustomMove = (moveId: string) =>
		Boolean(hedgeCache.allMoves.get(moveId)?.isCustom || hedgeCache.customMoves.has(moveId));

	const physical: string[] = [];
	const special: string[] = [];
	const status: string[] = [];

	const sortedEntries = Array.from(allMoveMap.entries()).sort((a, b) => {
		const aCustom = isCustomMove(a[0]) ? 1 : 0;
		const bCustom = isCustomMove(b[0]) ? 1 : 0;
		if (aCustom !== bCustom) return bCustom - aCustom;
		return a[1].localeCompare(b[1]);
	});

	for (const [moveId, fallbackName] of sortedEntries) {
		const moveObj = hedgeCache.allMoves.get(moveId);
		const cat = moveObj?.category || 'Status';
		const formattedMove = formatMovepoolEntryHtml(moveId, fallbackName);
		if (cat === 'Physical') physical.push(formattedMove);
		else if (cat === 'Special') special.push(formattedMove);
		else status.push(formattedMove);
	}

	const sections: string[] = [];
	if (physical.length) {
		sections.push(`${catIconHtml('Physical', 'https://')} ${physical.join(', ')}`);
	}
	if (special.length) {
		sections.push(`${catIconHtml('Special', 'https://')} ${special.join(', ')}`);
	}
	if (status.length) {
		sections.push(`${catIconHtml('Status', 'https://')} ${status.join(', ')}`);
	}

	const contentHtml = sections.length
		? sections.join('<br><br>')
		: `No movepool entries listed for ${escHtml(mon.name)}.`;

	return (
		`<div class="notice"><details>` +
		`<summary style="cursor:pointer;"><b>${escHtml(mon.name)} Movepool (${allMoveMap.size} moves)</b></summary>` +
		`<div style="margin-top:4px;line-height:1.5;">${contentHtml}</div>` +
		`</details></div>`
	);
}

function renderHedgeMonHtml(mon: HedgeMon, includeMovepool = false): string {
	const typeImgs = mon.types.map(t => typeIconHtml(t, 'https://')).join('');

	const a0 = mon.ability1 ? escHtml(mon.ability1) : '';
	const a1 = mon.ability2 ? escHtml(mon.ability2) : '';
	const aH = mon.hiddenAbility ? escHtml(mon.hiddenAbility) : '';

	const twoAbilStyle =
		'width: 102px; min-width: 102px; max-width: 102px; overflow: hidden; ' +
		'text-overflow: ellipsis; white-space: nowrap;';
	const hiddenAbilStyle =
		'width: 94px; min-width: 94px; max-width: 94px; overflow: hidden; ' +
		'text-overflow: ellipsis; white-space: nowrap;';

	const twoAbilHtml = `<span class="col twoabilitycol" style="${twoAbilStyle}">${a0 || '&nbsp;'}${a1 ? `<br>${a1}` : ''}</span>`;
	const hiddenAbilHtml = `<span class="col abilitycol" style="${hiddenAbilStyle}">${aH ? `<em>${aH}</em>` : '&nbsp;'}</span>`;

	const s = mon.stats;
	const statRowHtml =
		`<span class="col statcol"><em>HP</em><br>${s.hp}</span> ` +
		`<span class="col statcol"><em>Atk</em><br>${s.atk}</span> ` +
		`<span class="col statcol"><em>Def</em><br>${s.def}</span> ` +
		`<span class="col statcol"><em>SpA</em><br>${s.spa}</span> ` +
		`<span class="col statcol"><em>SpD</em><br>${s.spd}</span> ` +
		`<span class="col statcol"><em>Spe</em><br>${s.spe}</span> ` +
		`<span class="col bstcol"><em>BST<br>${s.bst}</em></span> `;

	const numColStyle =
		'width: 90px; min-width: 90px; max-width: 90px; font-size: 9px; ' +
		'overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left;';
	const nameColStyle =
		'width: 132px; min-width: 132px; max-width: 132px; ' +
		'overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
	const typeColStyle = 'width: 72px; min-width: 72px; max-width: 72px; white-space: nowrap;';
	const abilGroupStyle = 'float: left; min-height: 26px; width: 196px; min-width: 196px; max-width: 196px;';
	const piconStyle =
		'background: transparent url(&quot;https://play.pokemonshowdown.com/sprites/pokemonicons-sheet.png?v16&quot;) ' +
		'no-repeat scroll -0px -0px';

	const metaBits: string[] = [];
	if (mon.genderRatio) metaBits.push(`<font color="#686868">Gender:</font> ${escHtml(mon.genderRatio)}`);
	if (mon.nfe) metaBits.push(`<font color="#686868">NFE:</font> ${escHtml(mon.nfe)}`);
	if (mon.weight) metaBits.push(`<font color="#686868">Weight:</font> ${escHtml(mon.weight)}`);
	if (mon.size) metaBits.push(`<font color="#686868">Size:</font> ${escHtml(mon.size)}`);
	if (mon.colour) metaBits.push(`<font color="#686868">Colour:</font> ${escHtml(mon.colour)}`);
	if (mon.firstAppearance) metaBits.push(`<font color="#686868">First Appearance:</font> ${escHtml(mon.firstAppearance)}`);

	const metaLine = metaBits.length
		? `<div class="notice"><font size="1">${metaBits.join('&nbsp;|&#8287;&#8202;')}</font></div>`
		: '';
	const customAbilitySpoilers = includeMovepool ? buildCustomAbilitySpoilersHtml(mon) : '';
	const movepoolSection = includeMovepool ? buildCategorizedMovepoolHtml(mon) : '';

	return (
		`<div class="message"><ul class="utilichart"><li class="result">` +
		`<span class="col numcol" style="${numColStyle}">Hedgemons</span> ` +
		`<span class="col iconcol"><span class="picon" style="${piconStyle}"></span></span> ` +
		`<span class="col pokemonnamecol" style="${nameColStyle}">${escHtml(mon.name)}</span> ` +
		`<span class="col typecol" style="${typeColStyle}">${typeImgs}</span> ` +
		`<span style="${abilGroupStyle}">${twoAbilHtml}${hiddenAbilHtml}</span>` +
		`<span style="float: left; min-height: 26px">${statRowHtml}</span>` +
		`</li><li style="clear: both"></li></ul></div>${metaLine}${customAbilitySpoilers}${movepoolSection}`
	);
}

function renderHedgeMoveHtml(move: HedgeMove): string {
	const powerText = move.basePower > 0 ? String(move.basePower) : '—';
	const accText = move.accuracy === true ? '—' : `${move.accuracy}%`;
	const ppText = move.pp > 0 ? String(move.pp) : '—';

	const metaParts: string[] = [`<font color="#686868">Priority:</font> ${move.priority}`];
	if (move.sheerForce) metaParts.push('&#10003; Boosted by Sheer Force');
	if (move.otherProperties) metaParts.push(escHtml(move.otherProperties));
	if (move.range) metaParts.push(`<font color="#686868">Range:</font> ${escHtml(move.range)}`);
	if (move.distribution) metaParts.push(`<font color="#686868">Distribution:</font> ${escHtml(move.distribution)}`);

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

function renderHedgeAbilityHtml(ab: HedgeAbility): string {
	const distFooter = ab.distribution
		? `<div class="notice"><font size="1"><font color="#686868">Distribution:</font> ${escHtml(ab.distribution)}</font></div>`
		: '';
	return (
		`<div class="notice"><ul class="utilichart"><li class="result">` +
		`<span class="col namecol">${escHtml(ab.name)}</span> ` +
		`${formatDescHtml(ab.desc, 'abilitydesccol')} ` +
		`</li><li style="clear: both"></li></ul></div>${distFooter}`
	);
}

function renderHedgeItemHtml(item: HedgeItem): string {
	const num = item.spritenum ?? 0;
	const top = Math.floor(num / 16) * 24;
	const left = (num % 16) * 24;
	const spriteStyle =
		`background: transparent url(&quot;https://play.pokemonshowdown.com/sprites/itemicons-sheet.png?v1&quot;) ` +
		`no-repeat scroll -${left}px -${top}px`;
	const exclFooter = item.exclusive
		? `<div class="notice"><font size="1"><font color="#686868">Exclusive:</font> ${escHtml(item.exclusive)}</font></div>`
		: '';

	return (
		`<div class="notice"><ul class="utilichart"><li class="result">` +
		`<span class="col itemiconcol"><span class="itemicon" style="${spriteStyle}"></span></span> ` +
		`<span class="col namecol">${escHtml(item.name)}</span> ` +
		`${formatDescHtml(item.desc, 'itemdesccol')} ` +
		`</li><li style="clear: both"></li></ul></div>${exclFooter}`
	);
}

function renderHedgeStatusHtml(st: HedgeStatus): string {
	const meta: string[] = [];
	if (st.volatile) meta.push(`<font color="#686868">Volatile:</font> ${escHtml(st.volatile)}`);
	if (st.origin) meta.push(`<font color="#686868">Origin:</font> ${escHtml(st.origin)}`);
	const footer = meta.length
		? `<div class="notice"><font size="1">${meta.join('&nbsp;|&#8287;&#8202;')}</font></div>`
		: '';

	return (
		`<div class="notice"><ul class="utilichart"><li class="result">` +
		`<span class="col namecol">${escHtml(st.name)}</span> ` +
		`${formatDescHtml(st.effect, 'abilitydesccol')} ` +
		`</li><li style="clear: both"></li></ul></div>${footer}`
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

function splitSearchExpressions(rawQuery: string): string[] {
	return String(rawQuery || '')
		.split(/\s*(?:,|&&|\band\b)\s*/i)
		.map(s => s.trim())
		.filter(Boolean);
}

function matchColumnValue(actualVal: string, op: string, expectedVal: string): boolean {
	const actLower = actualVal.toLowerCase().trim();
	const expLower = expectedVal.toLowerCase().trim();
	const actNum = Number(actualVal.replace(/[^0-9.-]/g, ''));
	const expNum = Number(expectedVal.replace(/[^0-9.-]/g, ''));
	const bothNumeric = actualVal.trim() !== '' && !Number.isNaN(actNum) && expectedVal.trim() !== '' && !Number.isNaN(expNum);

	if (op === '=') return actLower === expLower || actLower.includes(expLower) || (bothNumeric && actNum === expNum);
	if (op === '!=') return actLower !== expLower && !actLower.includes(expLower);
	if (op === '>=') return bothNumeric ? actNum >= expNum : actLower >= expLower;
	if (op === '<=') return bothNumeric ? actNum <= expNum : actLower <= expLower;
	if (op === '>') return bothNumeric ? actNum > expNum : actLower > expLower;
	if (op === '<') return bothNumeric ? actNum < expNum : actLower < expLower;
	return actLower.includes(expLower);
}

function lookupRawColumn(rawRow: Record<string, string>, colName: string): string | undefined {
	const colId = toId(colName);
	if (!colId) return undefined;
	if (colId === 'pokemon' || colId === 'pokmon') return rawRow.pokmon || rawRow.pokemon;
	if (colId === 'color') return rawRow.colour || rawRow.color;
	if (colId === 'sheerforce' || colId === 'boostedbysheerforce') {
		return rawRow.boostedbysheerforce || rawRow.sheerforce;
	}
	return rawRow[colId];
}

async function resolveHdtHtml(rawInput: string): Promise<string> {
	const query = cleanMonDisplayName(rawInput.split(',')[0] || '');
	const queryId = toId(query);
	if (!queryId) {
		throw new ChatError('Usage: -hdt <pokemon/ability/move/item/status>' as ToTranslate);
	}

	await ensureHedgemonsData();

	const mon = hedgeCache.mons.get(queryId);
	if (mon) return renderHedgeMonHtml(mon, true);

	const move = hedgeCache.customMoves.get(queryId) || hedgeCache.allMoves.get(queryId);
	if (move) return renderHedgeMoveHtml(move);

	const ab = hedgeCache.customAbilities.get(queryId) || hedgeCache.allAbilities.get(queryId);
	if (ab) return renderHedgeAbilityHtml(ab);

	const item = hedgeCache.customItems.get(queryId) || hedgeCache.allItems.get(queryId);
	if (item) return renderHedgeItemHtml(item);

	const status = hedgeCache.statuses.get(queryId);
	if (status) return renderHedgeStatusHtml(status);

	throw new ChatError(`No Hedgemons Pokémon, move, ability, item, or status found for "${query}".` as ToTranslate);
}

async function resolveHMovepoolHtml(rawInput: string): Promise<string> {
	const query = cleanMonDisplayName(rawInput.split(',')[0] || '');
	const monId = toId(query);
	if (!monId) {
		throw new ChatError('Usage: -hmovepool <pokemon>' as ToTranslate);
	}

	await ensureHedgemonsData();
	const mon = hedgeCache.mons.get(monId);
	if (!mon) {
		throw new ChatError(`Hedgemons Pokémon "${query}" not found.` as ToTranslate);
	}

	return buildCategorizedMovepoolHtml(mon);
}

async function resolveHMoveSearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -hms <search criteria or Column = Value>' as ToTranslate);
	}

	await ensureHedgemonsData();
	const expressions = splitSearchExpressions(query);
	const pool = hedgeCache.customMoves.size ? hedgeCache.customMoves : hedgeCache.allMoves;

	const dataMatches: HedgeMove[] = [];
	const textMatches: HedgeMove[] = [];

	for (const move of pool.values()) {
		const hay =
			`${move.name} ${move.type} ${move.category} ${move.range} ` +
			`${move.otherProperties} ${move.distribution} ${move.desc}`.toLowerCase();

		let isDataMatch = false;
		let isTextMatch = true;

		for (const expr of expressions) {
			const colExpr = expr.match(/^([A-Za-z0-9_. ?]+?)\s*(!=|>=|<=|=|>|<)\s*(.+)$/);
			if (colExpr) {
				const colVal = lookupRawColumn(move.rawRow, colExpr[1]);
				if (colVal === undefined || !matchColumnValue(colVal, colExpr[2], colExpr[3])) {
					isTextMatch = false;
				} else {
					isDataMatch = true;
				}
				continue;
			}

			for (const tok of expr.toLowerCase().split(/\s+/).filter(Boolean)) {
				const numMatch = tok.match(/^(bp|power|acc|accuracy|pp|prio|priority)([><=]+)(-?\d+)$/);
				if (numMatch) {
					const key = numMatch[1];
					const op = numMatch[2];
					const target = Number(numMatch[3]);
					const actual =
						key === 'bp' || key === 'power'
							? move.basePower
							: key === 'acc' || key === 'accuracy'
								? move.accuracy === true
									? 100
									: move.accuracy
								: key === 'pp'
									? move.pp
									: move.priority;
					const pass =
						op === '>='
							? actual >= target
							: op === '<='
								? actual <= target
								: op === '>'
									? actual > target
									: op === '<'
										? actual < target
										: actual === target;
					if (!pass) isTextMatch = false;
					else isDataMatch = true;
					continue;
				}
				if (tok === 'sheerforce' || tok === 'sf') {
					if (!move.sheerForce) isTextMatch = false;
					else isDataMatch = true;
					continue;
				}
				if (move.type.toLowerCase() === tok || move.category.toLowerCase() === tok) {
					isDataMatch = true;
					continue;
				}
				if (!hay.includes(tok)) {
					isTextMatch = false;
				}
			}
		}

		if (isDataMatch && isTextMatch) dataMatches.push(move);
		else if (isTextMatch) textMatches.push(move);
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No Hedgemons moves found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hedgemons Move Search: ${query}`, ordered.map(renderHedgeMoveHtml));
}

async function resolveHDexSearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -hds <search criteria or Column = Value>' as ToTranslate);
	}

	await ensureHedgemonsData();
	const expressions = splitSearchExpressions(query);

	const dataMatches: HedgeMon[] = [];
	const textMatches: HedgeMon[] = [];

	for (const mon of hedgeCache.mons.values()) {
		const hay =
			`${mon.name} ${mon.types.join(' ')} ${mon.ability1} ${mon.ability2} ${mon.hiddenAbility} ` +
			`${mon.colour} ${mon.firstAppearance} ${mon.nfe}`.toLowerCase();

		let isDataMatch = false;
		let isTextMatch = true;

		for (const expr of expressions) {
			const colExpr = expr.match(/^([A-Za-z0-9_. ?]+?)\s*(!=|>=|<=|=|>|<)\s*(.+)$/);
			if (colExpr) {
				const colVal = lookupRawColumn(mon.rawRow, colExpr[1]);
				if (colVal === undefined || !matchColumnValue(colVal, colExpr[2], colExpr[3])) {
					isTextMatch = false;
				} else {
					isDataMatch = true;
				}
				continue;
			}

			for (const tok of expr.toLowerCase().split(/\s+/).filter(Boolean)) {
				const statMatch = tok.match(/^(hp|atk|attack|def|defense|spa|spd|spe|speed|bst)([><=]+)(\d+)$/);
				if (statMatch) {
					const k = statMatch[1];
					const op = statMatch[2];
					const target = Number(statMatch[3]);
					const actual =
						k === 'hp'
							? mon.stats.hp
							: k === 'atk' || k === 'attack'
								? mon.stats.atk
								: k === 'def' || k === 'defense'
									? mon.stats.def
									: k === 'spa'
										? mon.stats.spa
										: k === 'spd'
											? mon.stats.spd
											: k === 'spe' || k === 'speed'
												? mon.stats.spe
												: mon.stats.bst;
					const pass =
						op === '>='
							? actual >= target
							: op === '<='
								? actual <= target
								: op === '>'
									? actual > target
									: op === '<'
										? actual < target
										: actual === target;
					if (!pass) isTextMatch = false;
					else isDataMatch = true;
					continue;
				}
				if (mon.types.some(t => t.toLowerCase() === tok)) {
					isDataMatch = true;
					continue;
				}
				if (!hay.includes(tok)) {
					isTextMatch = false;
				}
			}
		}

		if (isDataMatch && isTextMatch) dataMatches.push(mon);
		else if (isTextMatch) textMatches.push(mon);
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No Hedgemons Pokémon found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hedgemons Dex Search: ${query}`, ordered.map(mon => renderHedgeMonHtml(mon, false)));
}

async function resolveHLearnHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (parts.length < 2) {
		throw new ChatError('Usage: -hlearn <pokemonname>, <movename>' as ToTranslate);
	}

	const cleanMonQuery = cleanMonDisplayName(parts[0]);
	const monId = toId(cleanMonQuery);
	const moveId = toId(parts[1]);
	await ensureHedgemonsData();

	const mon = hedgeCache.mons.get(monId);
	if (!mon) {
		throw new ChatError(`Hedgemons Pokémon "${cleanMonQuery}" not found.` as ToTranslate);
	}

	const moveObj = hedgeCache.allMoves.get(moveId);
	const moveDisplay = formatProperName(moveObj?.name || parts[1]);

	const inComp = mon.competitiveMoves.some(m => toId(m) === moveId);
	const inFull = mon.fullMovepool.some(m => toId(m) === moveId);
	const inDist = moveObj?.distribution
		? splitMoveList(moveObj.distribution).some(m => toId(cleanMonDisplayName(m)) === monId)
		: false;

	const canLearn = inComp || inFull || inDist;
	const tag = inComp ? ' (Competitive Moves)' : inFull || inDist ? ' (Full Movepool)' : '';

	const verdict = canLearn
		? `<b>${escHtml(mon.name)}</b> <span style="color:#2e7d32;"><b>can</b></span> learn <b>${escHtml(moveDisplay)}</b>${escHtml(tag)}.`
		: `<b>${escHtml(mon.name)}</b> <span style="color:#c62828;"><b>cannot</b></span> learn <b>${escHtml(moveDisplay)}</b>.`;

	return `<div class="notice">${verdict}</div>`;
}

async function resolveHAbilitySearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -has <ability search or Column = Value>' as ToTranslate);
	}

	await ensureHedgemonsData();
	const expressions = splitSearchExpressions(query);
	const pool = hedgeCache.customAbilities.size ? hedgeCache.customAbilities : hedgeCache.allAbilities;

	const dataMatches: HedgeAbility[] = [];
	const textMatches: HedgeAbility[] = [];

	for (const ab of pool.values()) {
		const hay = `${ab.name} ${ab.desc} ${ab.distribution}`.toLowerCase();
		let isDataMatch = false;
		let isTextMatch = true;

		for (const expr of expressions) {
			const colExpr = expr.match(/^([A-Za-z0-9_. ?]+?)\s*(!=|>=|<=|=|>|<)\s*(.+)$/);
			if (colExpr) {
				const colVal = lookupRawColumn(ab.rawRow, colExpr[1]);
				if (colVal === undefined || !matchColumnValue(colVal, colExpr[2], colExpr[3])) {
					isTextMatch = false;
				} else {
					isDataMatch = true;
				}
				continue;
			}

			for (const tok of expr.toLowerCase().split(/\s+/).filter(Boolean)) {
				if (ab.name.toLowerCase() === tok || toId(ab.name) === toId(tok)) {
					isDataMatch = true;
					continue;
				}
				if (!hay.includes(tok)) {
					isTextMatch = false;
				}
			}
		}

		if (isDataMatch && isTextMatch) dataMatches.push(ab);
		else if (isTextMatch) textMatches.push(ab);
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No Hedgemons abilities found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hedgemons Ability Search: ${query}`, ordered.map(renderHedgeAbilityHtml));
}

async function resolveHItemSearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -his <item search or Column = Value>' as ToTranslate);
	}

	await ensureHedgemonsData();
	const expressions = splitSearchExpressions(query);
	const pool = hedgeCache.customItems.size ? hedgeCache.customItems : hedgeCache.allItems;

	const dataMatches: HedgeItem[] = [];
	const textMatches: HedgeItem[] = [];

	for (const it of pool.values()) {
		const hay = `${it.name} ${it.desc} ${it.exclusive}`.toLowerCase();
		let isDataMatch = false;
		let isTextMatch = true;

		for (const expr of expressions) {
			const colExpr = expr.match(/^([A-Za-z0-9_. ?]+?)\s*(!=|>=|<=|=|>|<)\s*(.+)$/);
			if (colExpr) {
				const colVal = lookupRawColumn(it.rawRow, colExpr[1]);
				if (colVal === undefined || !matchColumnValue(colVal, colExpr[2], colExpr[3])) {
					isTextMatch = false;
				} else {
					isDataMatch = true;
				}
				continue;
			}

			for (const tok of expr.toLowerCase().split(/\s+/).filter(Boolean)) {
				if (it.name.toLowerCase() === tok || toId(it.name) === toId(tok)) {
					isDataMatch = true;
					continue;
				}
				if (!hay.includes(tok)) {
					isTextMatch = false;
				}
			}
		}

		if (isDataMatch && isTextMatch) dataMatches.push(it);
		else if (isTextMatch) textMatches.push(it);
	}

	const ordered = [...dataMatches, ...textMatches];
	if (!ordered.length) {
		throw new ChatError(`No Hedgemons items found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hedgemons Item Search: ${query}`, ordered.map(renderHedgeItemHtml));
}

async function resolveHStatusHtml(rawInput: string): Promise<string> {
	const query = rawInput.split(',')[0]?.trim() || '';
	if (!query) {
		throw new ChatError('Usage: -hstatus <status name or search>' as ToTranslate);
	}

	await ensureHedgemonsData();
	const qId = toId(query);
	const exact = hedgeCache.statuses.get(qId);
	if (exact) return renderHedgeStatusHtml(exact);

	const qLower = query.toLowerCase();
	const matches = Array.from(hedgeCache.statuses.values()).filter(
		st =>
			st.name.toLowerCase().includes(qLower) ||
			st.origin.toLowerCase().includes(qLower) ||
			st.effect.toLowerCase().includes(qLower)
	);

	if (!matches.length) {
		throw new ChatError(`No Hedgemons status found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hedgemons Status Search: ${query}`, matches.map(renderHedgeStatusHtml));
}

function dispatchDirectHtml(ctx: DirectHedgeContext, html: string, cmdName: string): void {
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

export async function tryHandleDirectHedgemonsMessage(ctx: DirectHedgeContext): Promise<boolean> {
	const msg = ctx.message;
	if (!msg?.content) return false;

	const trimmed = msg.content.trim();
	const match = trimmed.match(/^!(hdt|hmovepool|hms|hds|hlearn|has|his|hstatus)(?:\s+([\s\S]+))?$/i);
	if (!match) return false;

	const trigger = match[1].toLowerCase();
	const argText = (match[2] || '').trim();

	try {
		let html = '';
		if (trigger === 'hdt') html = await resolveHdtHtml(argText);
		else if (trigger === 'hmovepool') html = await resolveHMovepoolHtml(argText);
		else if (trigger === 'hms') html = await resolveHMoveSearchHtml(argText);
		else if (trigger === 'hds') html = await resolveHDexSearchHtml(argText);
		else if (trigger === 'hlearn') html = await resolveHLearnHtml(argText);
		else if (trigger === 'has') html = await resolveHAbilitySearchHtml(argText);
		else if (trigger === 'his') html = await resolveHItemSearchHtml(argText);
		else if (trigger === 'hstatus') html = await resolveHStatusHtml(argText);

		dispatchDirectHtml(ctx, html, trigger);
	} catch (err) {
		const errText = err instanceof Error ? err.message : String(err);
		msg.reply?.(errText as NoTranslate);
	}
	return true;
}

export const command: PSCommand = {
	name: 'hedgemons',
	help: 'Hedgemons Google Sheet lookup (-hdt, -hmovepool, -hms, -hds, -hlearn, -has, -his, -hstatus, -hreload).',
	syntax: 'CMD <query>',
	flags: { allowPMs: true },
	aliases: ['hdt', 'hmovepool', 'hms', 'hds', 'hlearn', 'has', 'his', 'hstatus', 'hreload'],
	perms: 'regular',
	categories: ['utility'],
	async run({ arg, originalCommand, broadcastHTML }) {
		const sub = (originalCommand[0] || 'hdt').toLowerCase();
		const text = (arg || '').trim();

		if (sub === 'hreload') {
			await ensureHedgemonsData(true);
			broadcastHTML('<div class="notice">Hedgemons Google Sheet data reloaded.</div>', { perm: 'voice' });
			return;
		}

		let html = '';
		if (sub === 'hmovepool') html = await resolveHMovepoolHtml(text);
		else if (sub === 'hms') html = await resolveHMoveSearchHtml(text);
		else if (sub === 'hds') html = await resolveHDexSearchHtml(text);
		else if (sub === 'hlearn') html = await resolveHLearnHtml(text);
		else if (sub === 'has') html = await resolveHAbilitySearchHtml(text);
		else if (sub === 'his') html = await resolveHItemSearchHtml(text);
		else if (sub === 'hstatus') html = await resolveHStatusHtml(text);
		else html = await resolveHdtHtml(text);

		broadcastHTML(html, { perm: 'voice' });
	},
};
