import type { Meter } from "@opentelemetry/api";
import { kafka } from "./kafka";
export function lag(high: string, low: string, committed: string) {
	const from = BigInt(committed) < 0n ? BigInt(low) : BigInt(committed);
	const delta = BigInt(high) - from;
	return delta > 0n ? Number(delta) : 0;
}
export function observeLag(meter: Meter) {
	const admin = kafka.admin();
	const observations = new Map<string, number>();
	let running = false;
	async function refresh() {
		if (running) return;
		running = true;
		try {
			await admin.connect();
			const fresh = new Map<string, number>();
			for (const topic of ["order.commands", "engine.events"]) {
				const ends = await admin.fetchTopicOffsets(topic);
				const offsets = await admin.fetchOffsets({
					groupId: "pulse-" + topic,
					topics: [topic],
				});
				for (const p of ends) {
					const current = offsets[0]?.partitions.find(
						(v) => v.partition === p.partition,
					);
					fresh.set(
						topic + "/" + p.partition,
						lag(p.high, p.low, current?.offset ?? "-1"),
					);
				}
			}
			observations.clear();
			for (const [key, value] of fresh) observations.set(key, value);
		} catch (e) {
			observations.clear();
			console.error("Kafka lag unavailable", e);
		} finally {
			running = false;
		}
	}
	meter.createObservableGauge("pulse_consumer_lag").addCallback((result) => {
		for (const [key, value] of observations) {
			const [topic, partition] = key.split("/");
			result.observe(value, { topic, partition });
		}
	});
	void refresh();
	setInterval(refresh, 10000).unref();
}
