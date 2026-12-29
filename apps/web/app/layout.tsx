import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import { PulseTheme } from "./theme";
import "./tokens.css";
import "./style.css";
import "./views.css";
import "./forecast.css";
import "./insights/style.css";
import "./scenarios.css";
import "./screener/style.css";
export const metadata = { title: "PulseX • Market simulator" };
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en">
			<body>
				<PulseTheme>{children}</PulseTheme>
			</body>
		</html>
	);
}
