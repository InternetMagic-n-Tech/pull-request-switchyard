import { registry } from '../instance';
import { prSlug, repoOf } from '../pull-request';
import { customTypes, filterLayers, hiddenRows, type CustomType } from '../storage';
import { fetchDiffViaBackground } from './client';
import { DiffPermissionError, DiffStatusSource } from './diff-status';
import { HideController } from './hide';
import { BUILTIN_LAYER, type Layer } from './lists';
import { FilterRunner } from './runner';

export const hide = new HideController();
export const tempLayer: Layer = { id: 'temp', label: 'Temporary', kind: 'temp', lists: {} };

let userLayers: Layer[] = [];
export const getUserLayers = () => userLayers;
export const getLayers = () => [BUILTIN_LAYER, ...userLayers, tempLayer];
export const currentRepo = () => repoOf(location.pathname);

export const diffs = new DiffStatusSource({
  reg: registry,
  fetchText: async url => {
    const r = await fetchDiffViaBackground(url);
    if (r.ok && r.text !== undefined) return r.text;
    throw r.reason === 'permission' ? new DiffPermissionError() : new Error(r.message ?? 'request failed');
  },
  origin: () => location.origin,
  pathname: () => location.pathname,
  repo: currentRepo,
  onLoad: () => runner.refresh(),
});

let custom: CustomType[] = [];
export const getCustomTypes = () => custom;
let hidden: string[] = [];
export const getHiddenRows = () => hidden;

export const runner: FilterRunner = new FilterRunner({ reg: registry, getLayers, repo: currentRepo, hide, diffs, customIds: () => custom.map(c => c.id), hiddenIds: () => hidden });

void customTypes.getValue().then(v => {
  custom = v;
  runner.refresh();
});
customTypes.watch(v => {
  custom = v;
  runner.refresh();
});

void hiddenRows.getValue().then(v => {
  hidden = v;
  runner.refresh();
});
hiddenRows.watch(v => {
  hidden = v;
  runner.refresh();
});

void filterLayers.getValue().then(v => {
  userLayers = v;
});
filterLayers.watch(v => {
  userLayers = v;
  runner.refresh();
});

export async function saveUserLayers(next: Layer[]) {
  userLayers = next;
  await filterLayers.setValue(next);
  runner.refresh();
}

let slug = '';
export function onNavigate(pathname: string) {
  const next = prSlug(pathname);
  if (next === slug) return;
  slug = next;
  runner.stop();
  tempLayer.lists = {};
}

export async function saveGlobalList(listId: string, patterns: string[]) {
  const global = getUserLayers().find(l => l.id === 'global');
  const lists = { ...(global?.lists ?? {}) };
  if (patterns.length) lists[listId] = patterns;
  else delete lists[listId];
  const rest = getUserLayers().filter(l => l.id !== 'global');
  await saveUserLayers([...rest, { id: 'global', label: 'Global', kind: 'global', lists }]);
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export async function saveCustomType(label: string, patterns: string[]): Promise<string | null> {
  const name = label.trim();
  const key = slugify(name);
  if (!key) return 'Enter a name.';
  if (!patterns.length) return 'Enter at least one pattern.';
  const id = `custom:${key}`;
  await saveGlobalList(id, patterns);
  const next = [...custom.filter(c => c.id !== id), { id, label: name }];
  custom = next;
  await customTypes.setValue(next);
  runner.refresh();
  return null;
}

export async function renameCustomType(id: string, label: string): Promise<string | null> {
  const name = label.trim();
  if (!name) return 'Enter a name.';
  custom = custom.map(c => (c.id === id ? { ...c, label: name } : c));
  await customTypes.setValue(custom);
  runner.refresh();
  return null;
}

export async function removeCustomType(id: string) {
  await saveGlobalList(id, []);
  custom = custom.filter(c => c.id !== id);
  await customTypes.setValue(custom);
  runner.refresh();
}

export async function hideRow(id: string) {
  hidden = [...hidden.filter(h => h !== id), id];
  await hiddenRows.setValue(hidden);
  runner.refresh();
}

export async function showRow(id: string) {
  hidden = hidden.filter(h => h !== id);
  await hiddenRows.setValue(hidden);
  runner.refresh();
}

export const getGlobalPatterns = (listId: string): string[] => getUserLayers().find(l => l.id === 'global')?.lists[listId] ?? [];
