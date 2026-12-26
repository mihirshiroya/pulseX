import "./style.css";
export const metadata = { title: "PulseX • Market simulator" };
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en">
			<body>{children}</body>
		</html>
	);
}
