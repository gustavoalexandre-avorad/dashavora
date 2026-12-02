import type { CustomValue } from "./metrics";
/** Missing and null custom values have identical semantics in every consumer. */
export function compactCustom(input: Record<string, CustomValue>) {
  const output: Record<string, CustomValue> = {};
  for (const [key, value] of Object.entries(input)) if (value !== null) output[key] = value;
  return output;
}