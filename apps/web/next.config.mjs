export default {
	devIndicators: false,
	turbopack: { root: process.cwd() + "/../.." },
	async rewrites() {
		return [
			...["auth", "markets", "orders", "me", "admin"].map((path) => ({
				source: "/" + path + "/:rest*",
				destination:
					(process.env.API_URL || "http://127.0.0.1:4000") +
					"/" +
					path +
					"/:rest*",
			})),
			{
				source: "/socket.io/:rest*",
				destination:
					(process.env.SOCKET_URL || "http://127.0.0.1:4001") +
					"/socket.io/:rest*",
			},
		];
	},
};
