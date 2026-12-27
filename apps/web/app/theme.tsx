"use client";
import { ThemeProvider, type Theme } from "@openuidev/react-components/theme";
import type { ReactNode } from "react";
const midnight = {
	background: "#080710",
	foreground: "#12101e",
	elevated: "#1c192b",
	sunk: "#0e0c18",
	borderDefault: "#ffffff17",
	borderInteractive: "#ffffff29",
	borderAccent: "#f692b5",
	textNeutralPrimary: "#f7f5ff",
	textNeutralSecondary: "#b6b1c6",
	textNeutralTertiary: "#a29bb4",
	textBrand: "#ff96bb",
	textSuccessPrimary: "#69dfc3",
	textDangerPrimary: "#ff879b",
	radiusM: "12px",
	radiusL: "18px",
	defaultChartPalette: ["#ff91b3", "#baabff", "#69dfc3"],
} satisfies Theme;
export function PulseTheme({ children }: { children: ReactNode }) {
	return (
		<ThemeProvider mode="dark" darkTheme={midnight}>
			{children}
		</ThemeProvider>
	);
}
