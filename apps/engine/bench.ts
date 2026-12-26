import { Book } from "./book";
const b = new Book();
let seed = 42;
function random(n: number) {
	seed = (seed * 16807) % 2147483647;
	return Math.floor((seed * n) / 2147483647);
}
const samples = [];
for (let i = 0; i < 100000; i++) {
	const order = {
		id: String(i),
		userId: String(random(500)),
		action: "BUY",
		outcome: random(2) ? "YES" : "NO",
		price: 1 + random(99),
		qty: 1 + random(10),
		tif: "GTC",
	} as const;
	const t = performance.now();
	b.place(order);
	samples.push(performance.now() - t);
}
console.log(
	"100k seeded buy orders, Node",
	process.version,
	"matching p99 ms",
	samples.sort((a, b) => a - b)[98999],
);
