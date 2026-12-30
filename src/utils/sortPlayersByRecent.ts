import { type Player, type Log } from '@/contexts/useAppData';

// 最後に対局した日時が新しい順。未対局のプレイヤーは末尾に、同時刻の場合は元の順番を保つ
export const sortPlayersByRecent = (players: Player[], logs: Log[]) => {
	const lastPlayed: { [playerID: string]: number } = {};
	for (const log of logs) {
		for (const id of log.playerIDs) {
			lastPlayed[id] = Math.max(lastPlayed[id] ?? 0, log.date);
		}
	}
	return players.toSorted((a, b) => (lastPlayed[b.id] ?? 0) - (lastPlayed[a.id] ?? 0));
};
