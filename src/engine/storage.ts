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

export interface CustomType {
  id: string;
  label: string;
}
export const customTypes = storage.defineItem<CustomType[]>('local:customTypes', { fallback: [] });

export const hiddenRows = storage.defineItem<string[]>('local:hiddenRows', { fallback: [] });

export type PanelSide = 'left' | 'right';
export const panelSide = storage.defineItem<PanelSide>('local:panelSide', { fallback: 'left' });
