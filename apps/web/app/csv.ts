export function cell(text: string) {
	const value = String(text);
	const prefix = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" : "";
	return '"' + prefix + value.replaceAll('"', '""') + '"';
}
export function downloadCsv(name: string, contents: string) {
	downloadFile(name, contents, "text/csv");
}
export function downloadFile(name: string, contents: string, mime: string) {
	const link = document.createElement("a");
	link.download = name;
	link.href = URL.createObjectURL(
		new Blob([contents], { type: mime + ";charset=utf-8" }),
	);
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
