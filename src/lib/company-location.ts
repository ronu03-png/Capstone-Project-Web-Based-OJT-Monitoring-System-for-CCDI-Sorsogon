/** Read both current region labels and older labels containing a city. */
export function companyLocationParts(value: string | null | undefined) {
  const location = value?.trim() ?? "";
  if (!location) return { region: "", place: "" };
  const match = /^(Outside Sorsogon|Within Sorsogon)\s*(?:-\s*(.*))?$/i.exec(location);
  if (match) return { region: /^outside/i.test(match[1]) ? "Outside Sorsogon" : "Within Sorsogon", place: match[2]?.trim() ?? "" };
  if (/^Sorsogon(?: Area)?$/i.test(location)) return { region: "Within Sorsogon", place: "" };
  return { region: /sorsogon/i.test(location) ? "Within Sorsogon" : "Outside Sorsogon", place: location };
}

export function companyLocationInput(form: FormData): { location: string | null; error?: string } {
  const region = String(form.get("locationRegion") ?? "").trim();
  if (!region) return { location: null };
  if (region === "Sorsogon City") return { location: "Within Sorsogon" };
  if (region !== "Outside Sorsogon" && region !== "Within Sorsogon") return { location: null, error: "Choose a valid location." };
  return { location: region };
}
