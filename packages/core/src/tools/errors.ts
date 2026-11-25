/**
 * An input a tool cannot answer (an unknown id, an ambiguous name, a value off its scale), with a
 * French message that says what to send instead: the model reads it as the tool's error and can
 * call the tool again; an MCP client shows it as is.
 */
export class ToolInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolInputError';
  }
}
