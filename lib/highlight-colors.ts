/** The highlighter's colours and what each one is for. The first one is the tool people start with. */
export const HIGHLIGHT_COLORS = [
  { tool: "highlight", color: "#fde047", name: "Yellow", meaning: "Key point" },
  { tool: "highlight-green", color: "#86efac", name: "Green", meaning: "Example" },
  { tool: "highlight-red", color: "#fca5a5", name: "Red", meaning: "Doubt" },
  { tool: "highlight-blue", color: "#93c5fd", name: "Blue", meaning: "Definition" },
] as const;

export const meaningOf = (color: string) => HIGHLIGHT_COLORS.find((each) => each.color === color)?.meaning;
