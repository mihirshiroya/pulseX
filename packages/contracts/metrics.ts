import { PrometheusExporter } from "@opentelemetry/exporter-prometheus";
import { MeterProvider } from "@opentelemetry/sdk-metrics";
import { metrics } from "@opentelemetry/api";
import { pool } from "../db";
export function instrument(port: number) {
	const provider = new MeterProvider({
		readers: [new PrometheusExporter({ host: "127.0.0.1", port })],
	});
	metrics.setGlobalMeterProvider(provider);
	const meter = provider.getMeter("pulse");
	if (port === 9464) {
		meter
			.createObservableGauge("pulse_ledger_net")
			.addCallback(async (result) => {
				result.observe(
					Number(
						(await pool.query("select sum(amount) as net from ledger")).rows[0]
							.net,
					),
				);
			});
		meter
			.createObservableGauge("pulse_outbox_age")
			.addCallback(async (result) => {
				result.observe(
					Number(
						(
							await pool.query(
								"select extract(epoch from now()-min(at)) as age from outbox where not sent",
							)
						).rows[0].age,
					),
				);
			});
	}
	return meter;
}
const histograms = new Map<
	string,
	ReturnType<ReturnType<typeof metrics.getMeter>["createHistogram"]>
>();
export function record(name: string, value: number, correlation: string) {
	let histogram = histograms.get(name);
	if (!histogram) {
		histogram = metrics.getMeter("pulse").createHistogram(name);
		histograms.set(name, histogram);
	}
	histogram.record(value);
	console.log(JSON.stringify({ name, value, correlation, at: Date.now() }));
}
