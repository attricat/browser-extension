import type { Identity, Listing, Definition, Template, Target, Draft } from './model.ts';
export const ext =
  (globalThis as typeof globalThis & { browser?: typeof chrome }).browser ?? chrome;
export type Library = { list: Listing[]; lexicon: Record<string, string> };
export type Commands = {
  openInstance: [{ base: string }, void];
  identity: [{}, Identity | undefined];
  disconnect: [{}, void];
  catalog: [{ locale: 'en' | 'pl' }, Library];
  definition: [{ code: string }, Definition];
  directory: [{}, [string, string][]];
  search: [
    {
      code: string;
      query: string;
      filters?: unknown[];
      relationships?: { field: string; selected_target_ids: string[] }[];
    },
    Target[],
  ];
  share: [{ code: string; capture: Template }, string];
  load: [{ id: string; code: string }, Template];
  create: [{ key: string; draft: Draft; tab: number }, void];
};
export async function call<K extends keyof Commands>(
  cmd: K,
  args: Commands[K][0] = {},
  scope?: string,
): Promise<Commands[K][1]> {
  const r = await ext.runtime.sendMessage({ cmd, args, scope });
  if (!r?.ok) throw Error(r?.error ?? 'Extension unavailable');
  return r.value;
}
export async function get<T>(key: string, area = ext.storage.session) {
  return (await area.get(key))[key] as T | undefined;
}
export async function set(key: string, value: unknown, area = ext.storage.session) {
  await area.set({ [key]: value });
}
export async function documentKey(scope: string, tab: number, url: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${scope}|${url}`));
  return (
    `clip:${tab}:` +
    Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
  );
}
