import type { PSCommand } from '@/types/chat';

const ADMINS = new Set(['fluxrays']); // lowercase alphanumeric Showdown user ID

export const command: PSCommand = {
	name: 'c',
	aliases: ['say'],
	help: 'Sends raw text or a Showdown command to the current room (or target room via room | msg).',
	syntax: 'CMD [room |] <message>',
	categories: ['system'],
	async run({ arg, message, send, broadcast }) {
		if (!ADMINS.has(message.author.id)) return;
		const text = arg.trim();
		if (!text) return;

		// Optional "roomid | message" format from PM or another room
		const roomMatch = text.match(/^([a-z0-9-]+)\s*\|\s*([\s\S]+)$/i);
		if (roomMatch) {
			send(`${roomMatch[1].toLowerCase()}|${roomMatch[2]}`);
			return;
		}

		// Otherwise sends directly in the room where you typed the command
		if (message.type === 'chat') {
			broadcast(text as any);
		}
	},
};
