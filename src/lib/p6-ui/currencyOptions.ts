/** Presentation registry supplied by the runtime's CLDR/ISO currency data.
 * It is not an entitlement or a commercial-policy allowlist.
 * An existing legacy code is preserved explicitly rather than silently replaced.
 */
export function p6CurrencyOptions(current: string, locale = 'fr') {
  const codes = Intl.supportedValuesOf('currency');
  const names = new Intl.DisplayNames([locale], { type: 'currency', fallback: 'code' });
  const options = codes.map(value => ({ value, label: `${value} · ${names.of(value) ?? value}` }));
  if (current && !codes.includes(current)) options.unshift({ value: current, label: `${current} · valeur existante à vérifier` });
  return options;
}
