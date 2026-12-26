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
export async function consume<T>(
	topic: string,
	apply: (event: T, offset: string) => Promise<unknown>,
) {
	const consumer = kafka.consumer({ groupId: "pulse-" + topic });
	await consumer.connect();
	await consumer.subscribe({ topic, fromBeginning: true });
	await consumer.run({
		autoCommit: false,
		eachMessage: async ({ partition, message }) => {
			if (!message.value) throw Error("empty message");
			await apply(JSON.parse(message.value.toString()), message.offset);
			await consumer.commitOffsets([
				{ topic, partition, offset: String(BigInt(message.offset) + 1n) },
			]);
		},
	});
}
