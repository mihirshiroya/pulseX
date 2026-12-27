// Report only aggregate values from structured application logs.
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
const groups = new Map();
for await (const line of createInterface({
	input: createReadStream(process.argv[2]),
})) {
	if (!line.startsWith('{"name":"pulse_')) continue;
	const { name, value, at } = JSON.parse(line);
	if (
		![
			"pulse_intake_ms",
			"pulse_match_ms",
			"pulse_order_gateway_ms",
			"pulse_trade_gateway_ms",
		].includes(name)
	)
		continue;
	if (!groups.has(name)) groups.set(name, { values: [], last: at, gap: 0 });
	const row = groups.get(name);
	row.gap = Math.max(row.gap, at - row.last);
	row.last = at;
	row.values.push(value);
}
const result = {};
for (const [name, { values, gap }] of groups) {
	values.sort((a, b) => a - b);
	result[name] = {
		samples: values.length,
		p95: values[Math.ceil(values.length * 0.95) - 1],
		maxGapMs: gap,
	};
}
console.log(JSON.stringify(result));
