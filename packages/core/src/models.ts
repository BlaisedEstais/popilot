/**
 * The names of the models as people read them (« Claude Haiku 5.5 », « GPT-6.2 Sol »), written in
 * this one place for every screen and every export: an id (`claude-haiku-5-5`) is never shown.
 * The ids are those of the configuration (`src/ai/config.ts`) and of the journal of the calls,
 * where a provider may also answer with a dated id (`claude-haiku-5-5-20261001`). Pure.
 */

/** `claude-<family>-<major>[-<minor>]`, then an optional date (`-20261001`). */
const CLAUDE = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/;
/** `gpt-<version>-<name>` (the backup models of OpenAI). */
const GPT = /^gpt-(\d+(?:\.\d+)*)-([a-z]+)$/;

function capitalized(word: string): string {
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

/** « Claude Opus 5.5 » for `claude-opus-5-5`, « GPT-6.2 Sol » for `gpt-6.2-sol` (an unknown id as it is). */
export function modelName(id: string): string {
  const claude = CLAUDE.exec(id);
  if (claude) {
    const [, family = '', major = '', minor] = claude;
    return `Claude ${capitalized(family)} ${minor === undefined ? major : `${major}.${minor}`}`;
  }
  const gpt = GPT.exec(id);
  if (gpt) {
    const [, version = '', name = ''] = gpt;
    return `GPT-${version} ${capitalized(name)}`;
  }
  return id;
}
