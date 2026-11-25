/**
 * Checks that a zod schema suits a structured output on both providers: Anthropic's native
 * structured outputs (no recursion, no open object, few optional fields) and OpenAI's strict mode
 * (every field required, `additionalProperties: false`). Use it in a test for each schema given
 * to `runTask`: `expect(structuredOutputProblems(MySchema)).toEqual([])`.
 */
import { z } from 'zod';

type JsonSchema = Record<string, unknown>;

function isObject(value: unknown): value is JsonSchema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Problems found, in French, with the path in the schema; empty when the schema is fine. */
export function structuredOutputProblems(schema: z.ZodType): string[] {
  let json: JsonSchema;
  try {
    json = z.toJSONSchema(schema, { io: 'output', unrepresentable: 'throw' }) as JsonSchema;
  } catch (error) {
    return [`schéma non convertible en JSON Schema : ${(error as Error).message}`];
  }
  const problems: string[] = [];
  const visit = (node: unknown, at: string): void => {
    if (!isObject(node)) return;
    if (typeof node.$ref === 'string')
      problems.push(`${at} : schéma récursif ($ref), refusé par les sorties structurées`);
    const isObjectType =
      node.type === 'object' || (Array.isArray(node.type) && node.type.includes('object'));
    if (isObjectType) {
      if (
        node.additionalProperties !== false ||
        node.patternProperties !== undefined ||
        node.propertyNames !== undefined
      ) {
        problems.push(
          `${at} : objet ouvert (z.record, passthrough), utiliser des clés fixes ou un tableau`,
        );
      }
      const required = new Set(Array.isArray(node.required) ? node.required : []);
      for (const key of Object.keys(isObject(node.properties) ? node.properties : {})) {
        if (!required.has(key))
          problems.push(
            `${at}.${key} : champ facultatif, utiliser .nullable() plutôt que .optional()`,
          );
      }
    }
    if (isObject(node.properties)) {
      for (const [name, sub] of Object.entries(node.properties)) visit(sub, `${at}.${name}`);
    }
    if (node.items !== undefined) visit(node.items, `${at}[]`);
    for (const key of ['anyOf', 'oneOf', 'allOf', 'prefixItems']) {
      const list = node[key];
      if (!Array.isArray(list)) continue;
      for (const [i, sub] of list.entries()) visit(sub, `${at}.${key}[${i}]`);
    }
    if (isObject(node.additionalProperties))
      visit(node.additionalProperties, `${at}.additionalProperties`);
  };
  visit(json, '(racine)');
  return [...new Set(problems)];
}
