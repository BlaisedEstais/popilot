/**
 * The welcome bubble of the fake browser (Blaise, 25/11) closed, as for a visitor who has already
 * seen it: the journeys that are not about it keep the page's height they were written for. The
 * bubble itself is checked in `retours-front.spec.ts`.
 */
export function sansBienvenue(baseURL: string) {
  return {
    cookies: [],
    origins: [
      {
        origin: new URL(baseURL).origin,
        localStorage: [{ name: 'popilot.bienvenue', value: 'fermee' }],
      },
    ],
  };
}
