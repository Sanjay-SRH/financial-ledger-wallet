// Builds CSV text for a statement (FR-8.4).
// A cell that starts with = + - @ (or a tab or carriage return) can be run as a formula when the file is
// opened in a spreadsheet, and names and notes are typed by users. So such a cell gets a leading
// apostrophe. Cells with commas, quotes or line breaks are put in quotes, with inner quotes doubled.
export function csvCell(value) {
    if (value === null || value === undefined) return '';
    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// header is an array of column names, rows is an array of arrays. Lines end with \r\n (RFC 4180).
export function toCsv(header, rows) {
    return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
