/**
 * Jalon's CSV exports, as the product makes them (`settings.integrations`, « Exports CSV »): UTF-8,
 * semicolon separator, one line per entry. Downloaded by the browser, nothing leaves the page.
 */
export function downloadCsv(
  name: string,
  header: readonly string[],
  rows: readonly (readonly (string | number)[])[],
): void {
  const cell = (v: string | number) => {
    const text = String(v);
    return /[;"\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const body = [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
  const blob = new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
