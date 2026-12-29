import { useEffect, useState } from "react";
import { Trash2, FolderOpen } from "lucide-react";
import type { Criteria } from "../../../../packages/contracts/screener";
type Entry = { id: string; name: string; criteria: Criteria };
export function Saved({
	token,
	criteria,
	apply,
}: {
	token: string;
	criteria: Criteria;
	apply: (c: Criteria) => void;
}) {
	const [name, setName] = useState("");
	const [items, list] = useState<Entry[]>();
	const [message, tell] = useState("");
	const [busy, wait] = useState(false);
	const [pending, confirm] = useState("");
	const [version, reload] = useState(0);
	useEffect(() => {
		const request = new AbortController();
		fetch("/me/screens", {
			headers: { authorization: "Bearer " + token },
			signal: request.signal,
		})
			.then(async (r) => {
				if (!r.ok) throw Error();
				const rows = await r.json();
				if (!request.signal.aborted) list(rows);
			})
			.catch(() => {
				if (!request.signal.aborted) tell("Saved screens could not be loaded.");
			});
		return () => request.abort();
	}, [token, version]);
	async function change(id?: string) {
		if (busy) return;
		wait(true);
		tell("");
		try {
			const r = await fetch(id ? "/me/screens/" + id : "/me/screens", {
				method: id ? "DELETE" : "POST",
				headers: {
					"Content-Type": "application/json",
					authorization: "Bearer " + token,
				},
				body: id ? undefined : JSON.stringify({ name, criteria }),
			});
			if (r.status === 409) {
				tell("Use a unique name and keep up to 20 screens.");
				return;
			}
			if (!r.ok) throw Error();
			if (id) {
				list((current) => current?.filter((entry) => entry.id !== id));
				tell("Screen deleted.");
			} else {
				const entry: Entry = await r.json();
				list((current) =>
					[...(current ?? []), entry].sort((a, b) =>
						a.name.localeCompare(b.name),
					),
				);
				setName("");
				tell("Screen saved.");
			}
		} catch {
			tell("Could not update your screens. Reload the list and try again.");
		} finally {
			wait(false);
			confirm("");
		}
	}
	return (
		<details className="myScreens">
			<summary>
				<FolderOpen size={16} />
				My screens {items ? "(" + items.length + "/20)" : ""}
			</summary>
			<p>
				Save these filters to your account. “Saved only” uses this browser’s
				bookmarks. Applying a screen refreshes results and clears the comparison
				list.
			</p>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					void change();
				}}
			>
				<input
					required
					maxLength={48}
					aria-label="Screen name"
					value={name}
					onChange={(e) => setName(e.target.value)}
					placeholder="Name this screen"
				/>
				<button
					className="primary"
					disabled={
						!items || busy || !name.trim() || criteria.min > criteria.max
					}
					type="submit"
				>
					Save screen
				</button>
				<button
					type="button"
					disabled={busy}
					onClick={() => {
						list(undefined);
						confirm("");
						tell("");
						reload((n) => n + 1);
					}}
				>
					Reload list
				</button>
			</form>
			<small role="status">{message}</small>
			{items?.map((entry) => (
				<div className="storedScan" key={entry.id}>
					<button
						type="button"
						title="Apply screen"
						disabled={busy}
						onClick={() => {
							apply(entry.criteria);
							confirm("");
							tell("Applied " + entry.name);
						}}
					>
						{entry.name}
					</button>
					<small>
						{entry.criteria.side} · {entry.criteria.range} ·{" "}
						{entry.criteria.order}
					</small>
					{pending === entry.id ? (
						<>
							<button
								type="button"
								disabled={busy}
								onClick={() => change(entry.id)}
							>
								Confirm delete
							</button>
							<button type="button" disabled={busy} onClick={() => confirm("")}>
								Cancel
							</button>
						</>
					) : (
						<button
							type="button"
							aria-label={"Delete " + entry.name}
							disabled={busy}
							onClick={() => confirm(entry.id)}
						>
							<Trash2 size={15} />
						</button>
					)}
				</div>
			))}
		</details>
	);
}
