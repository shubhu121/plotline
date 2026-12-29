import { useSyncExternalStore } from 'react';
import { Workspace } from './workspace';
import type { PlotterStatus } from '../render/plotter';
import type { WorkspaceState } from './workspace';

export const workspace = new Workspace();

export function useWorkspace(): WorkspaceState {
  return useSyncExternalStore(workspace.subscribe, workspace.getState);
}

export function usePlotterStatus(): PlotterStatus {
  return useSyncExternalStore(workspace.subscribeStatus, workspace.getStatus);
}

export function useHasLines(): boolean {
  return useSyncExternalStore(workspace.subscribeStatus, () => workspace.getStatus().generated > 0);
}
