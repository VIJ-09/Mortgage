/**
 * Formats a number as Canadian Dollars.
 * e.g. 450000 → "CA$450,000.00"
 */
export function formatCAD(value) {
  if (value == null) return "CA$0.00";
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 2,
  }).format(value);
}
