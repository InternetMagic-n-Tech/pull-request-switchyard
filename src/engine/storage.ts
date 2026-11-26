import { storage } from '#imports';
import type { AgentPrefs } from './reviewers/agents';
import { DEFAULT_PREFS } from './reviewers/agents';
import type { Layer } from './narrowing/lists';
import type { LocatorOverride } from './selectors/types';

export const locatorOverrides = storage.defineItem<Record<string, LocatorOverride>>('local:locatorOverrides', {
  fallback: {},
});

export const filterLayers = storage.defineItem<Layer[]>('local:filterLayers', { fallback: [] });

export const agentPrefs = storage.defineItem<AgentPrefs>('local:agentPrefs', { fallback: DEFAULT_PREFS });
