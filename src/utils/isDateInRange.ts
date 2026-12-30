// 日付はすべて YYYY-MM-DD 形式。from, to 当日も範囲に含み、未設定の側は制限しない
export const isDateInRange = (date: string, from: string | undefined, to: string | undefined) =>
	(!from || from <= date) && (!to || date <= to);
