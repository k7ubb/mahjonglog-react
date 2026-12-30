import { useState, useEffect, useContext, createContext, type ReactNode } from 'react';
import { useLoading } from '@/contexts/useLoading';
import { useUserData } from '@/contexts/useUserData';
import {
	getFirestoreLogs,
	getFirestoreDeletedLogs,
	addFirestoreLog,
	deleteFirestoreLog,
	restoreFirestoreLog,
	deleteFirestoreLogCompletely,
} from '@/repository/logRepository';
import {
	getFirestorePlayers,
	addFirestorePlayer,
	changeFirestorePlayerName,
	deleteFirestorePlayer
} from '@/repository/playerRepository';
import { calculateRegisterScore } from '@/utils/calculateRegisterScore';
import { formatDate } from '@/utils/formatDate';
import { isDateInRange } from '@/utils/isDateInRange';

export type Player = {
	id: string;
	name: string;
	otherApp: {
		rank: [number, number, number, number],
		score: number
	}
};

export type Score = {
	playerID: string;
	point: number;
	rank: 1 | 2 | 3 | 4;
};

export type Log = {
	id: string;
	date: number;
	playerIDs: [string, string, string, string];
	scores: [Score, Score, Score: Score];
};

export type AppData = {
	players: Player[];
	logs: Log[];
	deletedLogs: Log[];
	isFilterDialogOpen: boolean;
	filterFrom: string;
	filterTo: string;
	isFilterEnabled: boolean;
	filteredLogs: Log[];
};

type AppDataFunctions = {
	update: () => Promise<void>;
	addPlayer: (name: string) => Promise<void>;
	changePlayerName: (playerId: string, newName: string) => Promise<void>;
	deletePlayer: (playerId: string) => Promise<void>;
	addLog: (name: string[], rawPoints: number[]) => Promise<void>;
	deleteLog: (id: string) => Promise<void>;
	restoreLog: (id: string) => Promise<void>;
	deleteLogCompletely: () => Promise<void>;
	openFilterDialog: () => void;
	closeFilterDialog: () => void;
	setFilter: (from: string, to: string) => void;
};

type AppDataState = 'guest' | 'loading' | 'ready';

const AppDataContext = createContext<AppData & AppDataFunctions>(null!);

export const AppDataProvider = ({ children }: { children: ReactNode }) => {
	const { status, user } = useUserData();
	const { startLoading, endLoading } = useLoading();
	const [state, setState] = useState<AppDataState>(status === 'login' ? 'loading' : 'guest');
	const [players, setPlayers] = useState<Player[]>([]);
	const [logs, setLogs] = useState<Log[]>([]);
	const [deletedLogs, setDeletedLogs] = useState<Log[]>([]);
	const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false);
	const [filterFrom, setFilterFrom] = useState<string>('');
	const [filterTo, setFilterTo] = useState<string>('');
	const [filteredLogs, setFilteredLogs] = useState<Log[]>([]);
	const isFilterEnabled = filterTo !== '' && filterFrom !== '';

	const update = async () => {
		if (status !== 'login') { return; }
		setState('loading');
		startLoading();
		try {
			const [players, logs, deletedLogs] = await Promise.all([
				getFirestorePlayers(user.uid),
				getFirestoreLogs(user.uid),
				getFirestoreDeletedLogs(user.uid)
			]);
			setPlayers(players);
			setLogs(logs);
			setDeletedLogs(deletedLogs);
		} catch (error) {
			console.error('Error fetching appData:', error);
		} finally {
			setState('ready');
			endLoading();
		}
	};

	useEffect(() => {
		void update();
	}, [user]);

	useEffect(() => {
		if (status !== 'login') { return; }
		if (filterFrom && filterTo) {
			setFilteredLogs(logs.filter((log) => isDateInRange(formatDate(new Date(log.date)), filterFrom, filterTo)));
		} else {
			setFilteredLogs(logs);
		}
	}, [logs, filterFrom, filterTo]);

	const addPlayer = async (name: string) => {
		if (status !== 'login') { throw new Error('AppDataにアクセスするにはログインする必要があります'); }
		if (players.some((p) => p.name === name)) {
			throw new Error('この名前はすでに使われています');
		}
		await addFirestorePlayer(user.uid, name);
		await update();
	};

	const changePlayerName = async (pid: string, newName: string) => {
		if (status !== 'login') { throw new Error('AppDataにアクセスするにはログインする必要があります'); }
		await changeFirestorePlayerName(pid, newName);
		await update();
	};

	const deletePlayer = async (pid: string) => {
		if (status !== 'login') { throw new Error('AppDataにアクセスするにはログインする必要があります'); }
		await deleteFirestorePlayer(pid);
		await update();
	};

	const addLog = async (rawPlayerIDs: string[], rawPoints: number[]) => {
		if (status !== 'login') { throw new Error('AppDataにアクセスするにはログインする必要があります'); }
		if (rawPlayerIDs.includes('')) {
			throw new Error('プレイヤーを選択してください');
		}
		if (rawPlayerIDs.length !== new Set(rawPlayerIDs).size) {
			throw new Error('同じプレイヤーが複数存在します');
		}
		const total = rawPoints.reduce((a, b) => a + b, 0);
		if (total !== 1000) {
			throw new Error(
				`合計点が ${Math.abs(1000 - total) * 100} 点${
					total > 1000 ? '多い' : '少ない'
				}です。修正してください。`,
			);
		}
		const { playerIDs, scores } = calculateRegisterScore(rawPlayerIDs, rawPoints);
		await addFirestoreLog(user.uid, playerIDs, scores);
		await update();
	};

	const deleteLog = async (id: string) => {
		if (status !== 'login') { throw new Error('AppDataにアクセスするにはログインする必要があります'); }
		const deleteTarget = logs.find((log) => log.id === id);
		if (!deleteTarget) {
			throw new Error('log not found');
		}
		await deleteFirestoreLog(user.uid, id, deleteTarget);
		await update();
	};

	const restoreLog = async (id: string) => {
		if (status !== 'login') { throw new Error('AppDataにアクセスするにはログインする必要があります'); }
		const restoreTarget = deletedLogs.find((log) => log.id === id);
		if (!restoreTarget) {
			throw new Error('log not found');
		}
		await restoreFirestoreLog( user.uid, id, restoreTarget );
		await update();
	};

	const deleteLogCompletely = async () => {
		if (status !== 'login') { throw new Error('AppDataにアクセスするにはログインする必要があります'); }
		await deleteFirestoreLogCompletely(user.uid);
		await update();
	};

	if (state === 'loading') { return null; }

	return (
		<AppDataContext.Provider
			value={{
				players,
				logs,
				deletedLogs,
				isFilterDialogOpen,
				filterFrom,
				filterTo,
				isFilterEnabled,
				filteredLogs,
				update,
				openFilterDialog: () => setIsFilterDialogOpen(true),
				closeFilterDialog: () => setIsFilterDialogOpen(false),
				setFilter: (from, to) => {
					setFilterFrom(from);
					setFilterTo(to);
				},
				addPlayer,
				changePlayerName,
				deletePlayer,
				addLog,
				deleteLog,
				restoreLog,
				deleteLogCompletely
			}}
		>
			{children}
		</AppDataContext.Provider>
	);
};

export const useAppData = () => useContext(AppDataContext);
