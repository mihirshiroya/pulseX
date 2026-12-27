export const ticker = "https://api.coinbase.com/v2/prices/BTC-USD/spot";
// Quote heuristic for the simulator only. Never used to determine payouts.
export async function bitcoinQuote(strike: number, request = fetch) {
	if (!Number.isFinite(strike) || strike <= 0)
		throw Error("positive BTC strike required");
	try {
		const response = await request(ticker, {
			redirect: "error",
			signal: AbortSignal.timeout(2500),
		});
		if (!response.ok) return null;
		const { data } = await response.json();
		const spot = Number(data.amount);
		if (
			data.base !== "BTC" ||
			data.currency !== "USD" ||
			!Number.isFinite(spot) ||
			spot <= 0
		)
			return null;
		return Math.max(
			20,
			Math.min(80, Math.round(50 + 500 * (spot / strike - 1))),
		);
	} catch {
		return null;
	}
}
