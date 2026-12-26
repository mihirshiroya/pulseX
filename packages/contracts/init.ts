import { kafka } from "./kafka";
async function init() {
	const admin = kafka.admin();
	await admin.connect();
	try {
		await admin.createTopics({
			waitForLeaders: true,
			topics: ["order.commands", "engine.events", "market.events"].map(
				(topic) => ({ topic, numPartitions: 1, replicationFactor: 1 }),
			),
		});
	} finally {
		await admin.disconnect();
	}
}
init();
