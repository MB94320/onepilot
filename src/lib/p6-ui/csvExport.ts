/** Spreadsheet-facing CSV: preserve actual numbers and quote every potentially executable text.
 * OWASP CSV Injection (2026): the quoted tab prefix targets Excel human viewing.
 * It is intentionally part of CSV text; no universal round-trip guarantee is made.
 * https://community.owasp.org/attacks/CSV_Injection
 */
export function escapeP6CsvValue(value:string|number|boolean|null|undefined){
 if(value===null||value===undefined)return '';
 const dangerous=typeof value==='string'&&(/^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(value)||/^[\t\r\n]/.test(value));
 const text=dangerous?`\t${value}`:String(value);
 return dangerous||/[;"\n\r\t]/.test(text)?`"${text.replaceAll('"','""')}"`:text;
}
