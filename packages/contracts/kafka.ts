import { Kafka, Partitioners } from "kafkajs";
export const kafka = new Kafka({
	clientId: "pulse",
	brokers: [process.env.BROKER || "127.0.0.1:9092"],
});
export async function producer() {
	const p = kafka.producer({
		createPartitioner: Partitioners.DefaultPartitioner,
		maxInFlightRequests: 1,
	});
	await p.connect();
	return p;
}
export type Delivery<T> = { event: T; offset: string };
export async function consume<T>(
	topic: string,
	apply: (items: Delivery<T>[]) => Promise<unknown>,
) {
	const consumer = kafka.consumer({
		groupId: "pulse-" + topic,
		maxWaitTimeInMs: 20,
	});
	await consumer.connect();
	await consumer.subscribe({ topic, fromBeginning: true });
	await consumer.run({
		autoCommit: false,
		eachBatchAutoResolve: false,
		eachBatch: async ({
			batch,
			heartbeat,
			resolveOffset,
			isRunning,
			isStale,
		}) => {
			for (let i = 0; i < batch.messages.length; i += 128) {
				if (!isRunning() || isStale()) return;
				const items = batch.messages.slice(i, i + 128).map((message) => {
					if (!message.value) throw Error("empty message");
					return {
						event: JSON.parse(message.value.toString()),
						offset: message.offset,
					};
				});
				await apply(items);
				const offset = items[items.length - 1].offset;
				resolveOffset(offset);
				await consumer.commitOffsets([
					{
						topic,
						partition: batch.partition,
						offset: String(BigInt(offset) + 1n),
					},
				]);
				await heartbeat();
			}
		},
	});
}
