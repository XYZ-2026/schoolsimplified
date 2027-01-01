import { profiles } from "../catalog.mjs";

// Offer only the choices available for the current board and class.
export function academicFields(selection, available = profiles) {
  let matches = available;
  const fields = [];
  for (const [key, label] of [["board", "Education board"], ["grade", "Class"],
    ["track", "Stream"], ["medium", "Medium"]]) {
    const values = [...new Set(matches.map(profile => profile[key]).filter(Boolean).map(String))];
    if (!values.length || (key === "medium" && values.length === 1)) continue;
    fields.push({ key, label, values });
    if (!values.includes(selection[key])) break;
    matches = matches.filter(profile => String(profile[key]) === selection[key]);
  }
  return fields;
}

export function resolveProfile(selection, available = profiles) {
  return available.find(profile => profile.board === selection.board
    && String(profile.grade) === selection.grade && profile.track === selection.track
    && profile.medium === (selection.medium || "English"));
}
