import { LivePSStuff } from '@/sentinel/live';
import { ChatError } from '@/utils/chatError';

import type { NoTranslate, ToTranslate } from '@/i18n/types';
import type { PSCommand } from '@/types/chat';

const HK_SHEET_URL_OR_ID =
	'https://docs.google.com/spreadsheets/d/15f1iEd5oQbKXiRRSqGs4aQaLrNFYtL8Dpt6Spwlo71Q/edit?gid=179007646#gid=179007646';

const SHEET_TABS = {
	fullIndex: 'Pokedex',
	newMoves: 'Moves',
	newItems: 'Items',
	newAbilities: 'Abilities',
	newStatuses: 'Status Effects',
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

interface HkMon {
	id: string;
	dexNumber: string;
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

interface HkAbility {
	id: string;
	name: string;
	distribution: string;
	desc: string;
	isCustom: boolean;
	rawRow: Record<string, string>;
}

interface HkMove {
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

interface HkItem {
	id: string;
	name: string;
	exclusive: string;
	desc: string;
	spritenum?: number;
	isCustom: boolean;
	rawRow: Record<string, string>;
}

interface HkStatus {
	id: string;
	name: string;
	volatile: string;
	origin: string;
	effect: string;
	rawRow: Record<string, string>;
}

interface DirectHkContext {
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

const hkCache = {
	loaded: false,
	loading: null as Promise<void> | null,
	mons: new Map<string, HkMon>(),
	customAbilities: new Map<string, HkAbility>(),
	allAbilities: new Map<string, HkAbility>(),
	customMoves: new Map<string, HkMove>(),
	allMoves: new Map<string, HkMove>(),
	customItems: new Map<string, HkItem>(),
	allItems: new Map<string, HkItem>(),
	statuses: new Map<string, HkStatus>(),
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
			if (!id || hkCache.allMoves.has(id)) continue;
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
			const move: HkMove = {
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
			hkCache.allMoves.set(id, move);
			const nameId = toId(name);
			if (nameId && !hkCache.allMoves.has(nameId)) hkCache.allMoves.set(nameId, move);
		}
	};

	if (rawMoves) ingestBaseMoves(rawMoves);
	if (dexMin && typeof dexMin === 'object') {
		ingestBaseMoves(dexMin.dmMoves as Record<string, Record<string, unknown>> | undefined);
		const abils = dexMin.abilities as Record<string, Record<string, unknown>> | undefined;
		if (abils && typeof abils === 'object') {
			for (const [k, v] of Object.entries(abils)) {
				const id = toId(k);
				if (!id || hkCache.allAbilities.has(id) || !v || typeof v !== 'object') continue;
				const name = String(v.name || v.n || formatProperName(k)).trim();
				const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
				const ab: HkAbility = { id, name, distribution: '', desc, isCustom: false, rawRow: {} };
				hkCache.allAbilities.set(id, ab);
				const nameId = toId(name);
				if (nameId && !hkCache.allAbilities.has(nameId)) hkCache.allAbilities.set(nameId, ab);
			}
		}
		const items = dexMin.items as Record<string, Record<string, unknown>> | undefined;
		if (items && typeof items === 'object') {
			for (const [k, v] of Object.entries(items)) {
				const id = toId(k);
				if (!id || hkCache.allItems.has(id) || !v || typeof v !== 'object') continue;
				const name = String(v.name || v.n || formatProperName(k)).trim();
				const desc = String(v.shortDesc || v.sd || v.desc || v.d || '').trim();
				const it: HkItem = {
					id,
					name,
					exclusive: '',
					desc,
					spritenum: typeof v.spritenum === 'number' ? v.spritenum : undefined,
					isCustom: false,
					rawRow: {},
				};
				hkCache.allItems.set(id, it);
				const nameId = toId(name);
				if (nameId && !hkCache.allItems.has(nameId)) hkCache.allItems.set(nameId, it);
			}
		}
	}
}

async function fetchPrimaryTabRecords(sheetId: string, tabName: string): Promise<Array<Record<string, string>>> {
	const url = buildSheetCsvUrl(sheetId, tabName);
	const res = await fetch(url);
	if (!res.ok) {
		throw new ChatError(`Failed to fetch Hollow Knight tab "${tabName}" (HTTP ${res.status}).` as ToTranslate);
	}
	const text = await res.text();
	if (/<!doctype html/i.test(text.slice(0, 200))) {
		throw new ChatError(
			`Hollow Knight Google Sheet is private or inaccessible. Set sharing to "Anyone with the link can view".` as ToTranslate
		);
	}
	return rowsToRecords(parseCsvRows(text));
}

async function fetchOptionalTabRecords(sheetId: string, tabName: string): Promise<Array<Record<string, string>>> {
	try {
		const url = buildSheetCsvUrl(sheetId, tabName);
		const res = await fetch(url);
		if (!res.ok) return [];
		const text = await res.text();
		if (/<!doctype html/i.test(text.slice(0, 200))) return [];
		const rows = parseCsvRows(text);
		if (rows.length < 2) return [];
		const firstHeaders = new Set(rows[0].map(h => toId(h)));
		if (firstHeaders.has('dexnumber') || firstHeaders.has('movepool') || firstHeaders.has('ability1')) {
			return [];
		}
		return rowsToRecords(rows);
	} catch {
		return [];
	}
}

async function ensureHkData(forceReload = false): Promise<void> {
	if (hkCache.loaded && !forceReload) return;
	if (hkCache.loading && !forceReload) return hkCache.loading;

	const sheetId = extractSpreadsheetId(HK_SHEET_URL_OR_ID);
	if (!sheetId) {
		throw new ChatError('Hollow Knight Google Sheet link is not configured yet.' as ToTranslate);
	}

	hkCache.loading = (async () => {
		try {
			const [fullIndexRows, abilRows, moveRows, itemRows, statusRows] = await Promise.all([
				fetchPrimaryTabRecords(sheetId, SHEET_TABS.fullIndex),
				fetchOptionalTabRecords(sheetId, SHEET_TABS.newAbilities),
				fetchOptionalTabRecords(sheetId, SHEET_TABS.newMoves),
				fetchOptionalTabRecords(sheetId, SHEET_TABS.newItems),
				fetchOptionalTabRecords(sheetId, SHEET_TABS.newStatuses),
			]);

			hkCache.mons.clear();
			hkCache.customAbilities.clear();
			hkCache.allAbilities.clear();
			hkCache.customMoves.clear();
			hkCache.allMoves.clear();
			hkCache.customItems.clear();
			hkCache.allItems.clear();
			hkCache.statuses.clear();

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

				const movepoolCell = splitMoveList(row.movepool || '');
				const compCell = splitMoveList(row.competitivemoves || '');
				const fullCell = splitMoveList(row.fullmovepool || '');

				const mon: HkMon = {
					id,
					dexNumber: (row.dexnumber || '').trim(),
					name: cleanName,
					types,
					ability1: (row.ability1 || '').trim(),
					ability2: (row.ability2 || '').trim(),
					hiddenAbility: (row.hiddenability || '').trim(),
					stats: { hp, atk, def, spa, spd, spe, bst },
					competitiveMoves: compCell,
					fullMovepool: fullCell.length ? fullCell : movepoolCell,
					genderRatio: (row.genderratio || '').trim(),
					nfe: (row.nfe || '').trim(),
					weight: (row.weight || '').trim(),
					size: (row.size || '').trim(),
					colour: (row.colour || row.color || '').trim(),
					firstAppearance: (row.firstappearance || '').trim(),
					rawRow: cleanedRow,
				};
				hkCache.mons.set(id, mon);
			}

			// Abilities tab: Ability | Effect
			for (const row of abilRows) {
				const name = (row.ability || row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				const ab: HkAbility = {
					id,
					name,
					distribution: (row.distribution || '').trim(),
					desc: (row.effect || row.description || 'No effect listed.').trim(),
					isCustom: true,
					rawRow: row,
				};
				hkCache.customAbilities.set(id, ab);
				hkCache.allAbilities.set(id, ab);
			}

			// Moves tab: Move | Type | Category | BP | Accuracy | PP | Priority | Flags | Effect
			for (const row of moveRows) {
				const name = (row.move || row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				const type = TYPE_MAP[toId(row.type || '')] || 'Normal';
				const category = CAT_MAP[toId(row.category || '')] || 'Status';
				const basePower = Number(row.bp || row.power || row.basepower) || 0;
				const accuracy = parseAccuracyCell(row.accuracy || '');
				const pp = Number(row.pp) || 0;
				const priority = Number(row.priority) || 0;
				const flagsText = (row.flags || row.otherproperties || '').trim();
				const sheerForce =
					parseBoolYes(row.boostedbysheerforce || '') || /sheer\s*force/i.test(flagsText);
				const mv: HkMove = {
					id,
					name,
					type,
					category,
					basePower,
					accuracy,
					pp,
					range: (row.range || 'One Adjacent Pokémon').trim(),
					priority,
					otherProperties: flagsText,
					sheerForce,
					distribution: (row.distribution || '').trim(),
					desc: (row.effect || row.description || 'No effect listed.').trim(),
					isCustom: true,
					rawRow: row,
				};
				hkCache.customMoves.set(id, mv);
				hkCache.allMoves.set(id, mv);

				if (mv.distribution) {
					for (const distMon of splitMoveList(mv.distribution)) {
						const mon = hkCache.mons.get(toId(cleanMonDisplayName(distMon)));
						if (mon && !mon.fullMovepool.some(m => toId(m) === id)) {
							mon.fullMovepool.push(mv.name);
						}
					}
				}
			}

			// Items tab: Item | Effect
			for (const row of itemRows) {
				const name = (row.item || row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				const it: HkItem = {
					id,
					name,
					exclusive: (row.exclusive || '').trim(),
					desc: (row.effect || row.description || 'No effect listed.').trim(),
					isCustom: true,
					rawRow: row,
				};
				hkCache.customItems.set(id, it);
				hkCache.allItems.set(id, it);
			}

			// Status Effects tab: Status | Effect
			for (const row of statusRows) {
				const name = (row.status || row.newstatus || row.name || '').trim();
				const id = toId(name);
				if (!id) continue;
				hkCache.statuses.set(id, {
					id,
					name,
					volatile: (row.volatile || '').trim(),
					origin: (row.origin || '').trim(),
					effect: (row.effect || 'No effect listed.').trim(),
					rawRow: row,
				});
			}

			await loadBaseFallbackData();
			hkCache.loaded = true;
		} finally {
			hkCache.loading = null;
		}
	})();

	return hkCache.loading;
}

function buildCustomAbilitySpoilersHtml(mon: HkMon): string {
	const seenAbilIds = new Set<string>();
	const spoilers: string[] = [];

	for (const rawAbil of [mon.ability1, mon.ability2, mon.hiddenAbility]) {
		const abId = toId(rawAbil);
		if (!abId || seenAbilIds.has(abId)) continue;
		seenAbilIds.add(abId);

		const customAb = hkCache.customAbilities.get(abId);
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
	const moveObj = hkCache.allMoves.get(moveId);
	const displayName = escHtml(formatProperName(moveObj?.name || fallbackName));
	const isCustom = Boolean(moveObj?.isCustom || hkCache.customMoves.has(moveId));
	return isCustom ? `<b>${displayName}</b>` : displayName;
}

function buildCategorizedMovepoolHtml(mon: HkMon): string {
	const allMoveMap = new Map<string, string>();
	for (const m of [...mon.competitiveMoves, ...mon.fullMovepool]) {
		const id = toId(m);
		if (!id) continue;
		const moveObj = hkCache.allMoves.get(id);
		allMoveMap.set(id, formatProperName(moveObj?.name || m));
	}

	const isCustomMove = (moveId: string) =>
		Boolean(hkCache.allMoves.get(moveId)?.isCustom || hkCache.customMoves.has(moveId));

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
		const moveObj = hkCache.allMoves.get(moveId);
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

function renderHkMonHtml(mon: HkMon, includeMovepool = false): string {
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

	const badgeLabel = mon.dexNumber ? `#${mon.dexNumber}` : 'HK';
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
		`<span class="col numcol" style="${numColStyle}">${escHtml(badgeLabel)}</span> ` +
		`<span class="col iconcol"><span class="picon" style="${piconStyle}"></span></span> ` +
		`<span class="col pokemonnamecol" style="${nameColStyle}">${escHtml(mon.name)}</span> ` +
		`<span class="col typecol" style="${typeColStyle}">${typeImgs}</span> ` +
		`<span style="${abilGroupStyle}">${twoAbilHtml}${hiddenAbilHtml}</span>` +
		`<span style="float: left; min-height: 26px">${statRowHtml}</span>` +
		`</li><li style="clear: both"></li></ul></div>${metaLine}${customAbilitySpoilers}${movepoolSection}`
	);
}

function renderHkMoveHtml(move: HkMove): string {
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

function renderHkAbilityHtml(ab: HkAbility): string {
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

function renderHkItemHtml(item: HkItem): string {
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

function renderHkStatusHtml(st: HkStatus): string {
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
	if (colId === 'move') return rawRow.move || rawRow.name;
	if (colId === 'ability') return rawRow.ability || rawRow.name;
	if (colId === 'item') return rawRow.item || rawRow.name;
	if (colId === 'status') return rawRow.status || rawRow.newstatus || rawRow.name;
	if (colId === 'power' || colId === 'basepower') return rawRow.bp || rawRow.power || rawRow.basepower;
	if (colId === 'description' || colId === 'desc') return rawRow.effect || rawRow.description;
	if (colId === 'color') return rawRow.colour || rawRow.color;
	if (colId === 'sheerforce' || colId === 'boostedbysheerforce') {
		return rawRow.boostedbysheerforce || rawRow.sheerforce || rawRow.flags;
	}
	return rawRow[colId];
}

async function resolveHkDtHtml(rawInput: string): Promise<string> {
	const query = cleanMonDisplayName(rawInput.split(',')[0] || '');
	const queryId = toId(query);
	if (!queryId) {
		throw new ChatError('Usage: -hkdt <pokemon/ability/move/item/status>' as ToTranslate);
	}

	await ensureHkData();

	const mon = hkCache.mons.get(queryId);
	if (mon) return renderHkMonHtml(mon, true);

	const move = hkCache.customMoves.get(queryId) || hkCache.allMoves.get(queryId);
	if (move) return renderHkMoveHtml(move);

	const ab = hkCache.customAbilities.get(queryId) || hkCache.allAbilities.get(queryId);
	if (ab) return renderHkAbilityHtml(ab);

	const item = hkCache.customItems.get(queryId) || hkCache.allItems.get(queryId);
	if (item) return renderHkItemHtml(item);

	const status = hkCache.statuses.get(queryId);
	if (status) return renderHkStatusHtml(status);

	throw new ChatError(`No Hollow Knight Pokémon, move, ability, item, or status found for "${query}".` as ToTranslate);
}

async function resolveHkMovepoolHtml(rawInput: string): Promise<string> {
	const query = cleanMonDisplayName(rawInput.split(',')[0] || '');
	const monId = toId(query);
	if (!monId) {
		throw new ChatError('Usage: -hkmovepool <pokemon>' as ToTranslate);
	}

	await ensureHkData();
	const mon = hkCache.mons.get(monId);
	if (!mon) {
		throw new ChatError(`Hollow Knight Pokémon "${query}" not found.` as ToTranslate);
	}

	return buildCategorizedMovepoolHtml(mon);
}

async function resolveHkMoveSearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -hkms <search criteria or Column = Value>' as ToTranslate);
	}

	await ensureHkData();
	const expressions = splitSearchExpressions(query);
	const pool = hkCache.customMoves.size ? hkCache.customMoves : hkCache.allMoves;

	const dataMatches: HkMove[] = [];
	const textMatches: HkMove[] = [];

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
		throw new ChatError(`No Hollow Knight moves found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hollow Knight Move Search: ${query}`, ordered.map(renderHkMoveHtml));
}

async function resolveHkDexSearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -hkds <search criteria or Column = Value>' as ToTranslate);
	}

	await ensureHkData();
	const expressions = splitSearchExpressions(query);

	const dataMatches: HkMon[] = [];
	const textMatches: HkMon[] = [];

	for (const mon of hkCache.mons.values()) {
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
		throw new ChatError(`No Hollow Knight Pokémon found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hollow Knight Dex Search: ${query}`, ordered.map(mon => renderHkMonHtml(mon, false)));
}

async function resolveHkLearnHtml(rawInput: string): Promise<string> {
	const parts = rawInput.split(',').map(p => p.trim()).filter(Boolean);
	if (parts.length < 2) {
		throw new ChatError('Usage: -hklearn <pokemonname>, <movename>' as ToTranslate);
	}

	const cleanMonQuery = cleanMonDisplayName(parts[0]);
	const monId = toId(cleanMonQuery);
	const moveId = toId(parts[1]);
	await ensureHkData();

	const mon = hkCache.mons.get(monId);
	if (!mon) {
		throw new ChatError(`Hollow Knight Pokémon "${cleanMonQuery}" not found.` as ToTranslate);
	}

	const moveObj = hkCache.allMoves.get(moveId);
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

async function resolveHkAbilitySearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -hkas <ability search or Column = Value>' as ToTranslate);
	}

	await ensureHkData();
	const expressions = splitSearchExpressions(query);
	const pool = hkCache.customAbilities.size ? hkCache.customAbilities : hkCache.allAbilities;

	const dataMatches: HkAbility[] = [];
	const textMatches: HkAbility[] = [];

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
		throw new ChatError(`No Hollow Knight abilities found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hollow Knight Ability Search: ${query}`, ordered.map(renderHkAbilityHtml));
}

async function resolveHkItemSearchHtml(rawInput: string): Promise<string> {
	const query = rawInput.trim();
	if (!query) {
		throw new ChatError('Usage: -hkis <item search or Column = Value>' as ToTranslate);
	}

	await ensureHkData();
	const expressions = splitSearchExpressions(query);
	const pool = hkCache.customItems.size ? hkCache.customItems : hkCache.allItems;

	const dataMatches: HkItem[] = [];
	const textMatches: HkItem[] = [];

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
		throw new ChatError(`No Hollow Knight items found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hollow Knight Item Search: ${query}`, ordered.map(renderHkItemHtml));
}

async function resolveHkStatusHtml(rawInput: string): Promise<string> {
	const query = rawInput.split(',')[0]?.trim() || '';
	if (!query) {
		throw new ChatError('Usage: -hkstatus <status name or search>' as ToTranslate);
	}

	await ensureHkData();
	const qId = toId(query);
	const exact = hkCache.statuses.get(qId);
	if (exact) return renderHkStatusHtml(exact);

	const qLower = query.toLowerCase();
	const matches = Array.from(hkCache.statuses.values()).filter(
		st =>
			st.name.toLowerCase().includes(qLower) ||
			st.origin.toLowerCase().includes(qLower) ||
			st.effect.toLowerCase().includes(qLower)
	);

	if (!matches.length) {
		throw new ChatError(`No Hollow Knight status found matching "${query}".` as ToTranslate);
	}

	return wrapSearchResultsHtml(`Hollow Knight Status Search: ${query}`, matches.map(renderHkStatusHtml));
}

function dispatchDirectHtml(ctx: DirectHkContext, html: string, cmdName: string): void {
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

export async function tryHandleDirectHkMessage(ctx: DirectHkContext): Promise<boolean> {
	const msg = ctx.message;
	if (!msg?.content) return false;

	const trimmed = msg.content.trim();
	const match = trimmed.match(/^!(hkdt|hkmovepool|hkms|hkds|hklearn|hkas|hkis|hkstatus)(?:\s+([\s\S]+))?$/i);
	if (!match) return false;

	const trigger = match[1].toLowerCase();
	const argText = (match[2] || '').trim();

	try {
		let html = '';
		if (trigger === 'hkdt') html = await resolveHkDtHtml(argText);
		else if (trigger === 'hkmovepool') html = await resolveHkMovepoolHtml(argText);
		else if (trigger === 'hkms') html = await resolveHkMoveSearchHtml(argText);
		else if (trigger === 'hkds') html = await resolveHkDexSearchHtml(argText);
		else if (trigger === 'hklearn') html = await resolveHkLearnHtml(argText);
		else if (trigger === 'hkas') html = await resolveHkAbilitySearchHtml(argText);
		else if (trigger === 'hkis') html = await resolveHkItemSearchHtml(argText);
		else if (trigger === 'hkstatus') html = await resolveHkStatusHtml(argText);

		dispatchDirectHtml(ctx, html, trigger);
	} catch (err) {
		const errText = err instanceof Error ? err.message : String(err);
		msg.reply?.(errText as NoTranslate);
	}
	return true;
}

export const command: PSCommand = {
	name: 'hkdt',
	help: 'Hollow Knight Google Sheet lookup (-hkdt, -hkmovepool, -hkms, -hkds, -hklearn, -hkas, -hkis, -hkstatus, -hkreload).',
	syntax: 'CMD <query>',
	flags: { allowPMs: true },
	aliases: ['hk', 'hkmovepool', 'hkms', 'hkds', 'hklearn', 'hkas', 'hkis', 'hkstatus', 'hkreload'],
	perms: 'regular',
	categories: ['utility'],
	async run({ arg, originalCommand, broadcastHTML }) {
		const sub = (originalCommand[0] || 'hkdt').toLowerCase();
		const text = (arg || '').trim();

		if (sub === 'hkreload') {
			await ensureHkData(true);
			broadcastHTML('<div class="notice">Hollow Knight Google Sheet data reloaded.</div>', { perm: 'voice' });
			return;
		}

		let html = '';
		if (sub === 'hkmovepool') html = await resolveHkMovepoolHtml(text);
		else if (sub === 'hkms') html = await resolveHkMoveSearchHtml(text);
		else if (sub === 'hkds') html = await resolveHkDexSearchHtml(text);
		else if (sub === 'hklearn') html = await resolveHkLearnHtml(text);
		else if (sub === 'hkas') html = await resolveHkAbilitySearchHtml(text);
		else if (sub === 'hkis') html = await resolveHkItemSearchHtml(text);
		else if (sub === 'hkstatus') html = await resolveHkStatusHtml(text);
		else html = await resolveHkDtHtml(text);

		broadcastHTML(html, { perm: 'voice' });
	},
};
