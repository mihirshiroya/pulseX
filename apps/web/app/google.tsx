"use client";
import { useEffect, useRef, useState } from "react";
type Identity = {
	accounts: {
		id: {
			initialize(options: {
				client_id: string;
				callback: (data: { credential: string }) => void;
			}): void;
			renderButton(element: HTMLElement, options: { theme: string }): void;
		};
	};
};
export function GoogleLogin({
	accept,
}: {
	accept: (credential: string) => void;
}) {
	const box = useRef<HTMLDivElement>(null);
	const callback = useRef(accept);
	const [failed, fail] = useState(false);
	useEffect(() => {
		callback.current = accept;
	}, [accept]);
	useEffect(() => {
		let active = true;
		const script = document.createElement("script");
		fetch("/auth/config")
			.then((r) => r.json())
			.then(({ googleClientId }) => {
				if (!active || !googleClientId) return;
				script.src = "https://accounts.google.com/gsi/client";
				script.async = true;
				script.onerror = () => fail(true);
				script.onload = () => {
					if (!active || !box.current) return;
					const google = (window as Window & { google?: Identity }).google;
					if (!google) {
						fail(true);
						return;
					}
					google.accounts.id.initialize({
						client_id: googleClientId,
						callback: ({ credential }) => {
							if (active) callback.current(credential);
						},
					});
					google.accounts.id.renderButton(box.current, { theme: "outline" });
				};
				document.head.appendChild(script);
			})
			.catch(() => fail(true));
		return () => {
			active = false;
			script.remove();
		};
	}, []);
	return (
		<div ref={box}>
			{failed ? "Google sign-in unavailable. Use email instead." : null}
		</div>
	);
}
