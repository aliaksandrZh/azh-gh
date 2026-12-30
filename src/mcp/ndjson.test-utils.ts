export interface NdjsonState {
  text: string;
  responses: Record<string, unknown>[];
}

export function createNdjsonState(): NdjsonState {
  return { text: "", responses: [] };
}

/** Consumes complete newline-delimited JSON lines from the accumulated text. */
export function appendNdjson(state: NdjsonState, chunk: string): void {
  state.text += chunk;
  for (;;) {
    const newline = state.text.indexOf("\n");
    if (newline === -1) return;
    const line = state.text.slice(0, newline).trim();
    state.text = state.text.slice(newline + 1);
    if (line.length > 0) state.responses.push(JSON.parse(line) as Record<string, unknown>);
  }
}
