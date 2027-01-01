export type ProviderBadge = "connected" | "detected" | "needs key" | "not available";

export function providerBadge(input: {
  id: string;
  available: boolean;
  active: string | null;
}): ProviderBadge {
  if (input.active === input.id) return "connected";
  if (input.available) return "detected";
  if (input.id === "openai" || input.id === "anthropic") return "needs key";
  return "not available";
}
