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
