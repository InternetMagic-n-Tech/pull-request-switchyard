import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/primitives/button';
import { getDoctorLevel, subscribeDoctor, type DoctorLevel } from '@/engine/health/state';
import { panelSide, type PanelSide } from '@/engine/storage';
import { githubIsDark } from '@/engine/theme';
import { cn } from '@/utils/index';
import { ReviewersSection } from './ReviewersSection';
import { HarvestSection } from './HarvestSection';
import { HistorySection } from './HistorySection';
import { NarrowSection } from './NarrowSection';
import { PickerSection } from './PickerSection';
import { RulesSection } from './RulesSection';

const DOT: Record<NonNullable<DoctorLevel> | 'none', string> = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  error: 'bg-red-500',
  none: 'bg-zinc-400',
};
const SUMMARY = { ok: 'all checks passed', warn: 'needs attention', error: 'problems found', none: 'not checked yet' } as const;

function PanelInner() {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<PanelSide>('left');
  useEffect(() => {
    void panelSide.getValue().then(setSide);
    return panelSide.watch(setSide);
  }, []);
  const right = side === 'right';
  const ref = useRef<HTMLDivElement>(null);
  const level = useSyncExternalStore(subscribeDoctor, getDoctorLevel);
  const dot = <span className={cn('inline-block h-2.5 w-2.5 shrink-0 rounded-full', DOT[level ?? 'none'])} />;
  const getHost = () => (ref.current?.getRootNode() as ShadowRoot | undefined)?.host ?? null;

  return (
    <div
      ref={ref}
      className={cn('fixed z-[2147483000] font-sans text-xs text-foreground', right ? 'right-0' : 'left-0', open ? 'top-3' : 'top-1/3', githubIsDark() && 'dark')}
    >
      {open ? (
        <div className={cn('flex max-h-[calc(100dvh-1.5rem)] w-64 max-w-[90vw] flex-col border bg-background shadow-lg has-[textarea]:w-[28rem]', right ? 'rounded-l-lg border-r-0' : 'rounded-r-lg border-l-0')}>
          <header className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
            <span
              className="flex items-center gap-2 text-sm font-semibold"
              title={`The dot is the Doctor's verdict for this page: ${SUMMARY[level ?? 'none']}. Green: all good. Amber: needs attention. Red: problems. Grey: not checked yet. Details are in the extension popup, Doctor tab.`}
            >
              {dot}
              Switchyard
            </span>
            <span className="flex gap-1">
              <Button size="sm" variant="outline" title={`Move this panel to the ${right ? 'left' : 'right'} edge of the page, so the other side (and GitHub's file tree) stays visible. Remembered.`} onClick={() => void panelSide.setValue(right ? 'left' : 'right')} aria-label="Switch side">
                {right ? '⇠' : '⇢'}
              </Button>
              <Button size="sm" variant="outline" title={`Hide this panel. The Switchyard tab stays on the ${right ? 'right' : 'left'} edge so you can open it again.`} onClick={() => setOpen(false)} aria-label="Close panel">
                Close ×
              </Button>
            </span>
          </header>
          <div className="min-h-0 space-y-3 overflow-auto p-3">
            <HarvestSection />
            <ReviewersSection />
            <NarrowSection />
            <RulesSection />
            <HistorySection />
            <PickerSection getHost={getHost} />
            <section className="space-y-1">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" title="Ideas that are planned but not built yet.">Coming soon</h3>
              <p className="text-[10px] text-muted-foreground">Rich-text export, AI locator repair, agent-specific capture rules.</p>
            </section>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          title={`Open Switchyard: capture review feedback as markdown, filter files, and more. The dot shows the Doctor's verdict: ${SUMMARY[level ?? 'none']}.`}
          className={cn('flex items-center gap-2 border bg-background px-2 py-4 text-xs font-semibold shadow-md hover:bg-accent [writing-mode:vertical-rl]', right ? 'rounded-l-md border-r-0' : 'rounded-r-md border-l-0')}
        >
          {dot}
          Switchyard
        </button>
      )}
    </div>
  );
}

class Boundary extends Component<{ children: ReactNode }, { error: Error | null; where: string }> {
  state = { error: null as Error | null, where: '' };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('[Switchyard] panel crashed', error, info.componentStack);
    this.setState({ where: (info.componentStack ?? '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 4).join('\n') });
  }
  render() {
    const { error, where } = this.state;
    return error ? (
      <div className="fixed left-0 top-1/3 z-[2147483000] max-w-xs rounded-r-md border border-l-0 border-red-500 bg-white p-2 text-xs text-red-700 shadow-md">
        <p className="font-semibold">Switchyard crashed</p>
        <p className="break-words font-mono text-[10px]">{error.message}</p>
        {where && <pre className="mt-1 whitespace-pre-wrap font-mono text-[10px] text-zinc-600">{where}</pre>}
        <p className="mt-1 text-[10px] text-zinc-600">Copy this text and send it along.</p>
      </div>
    ) : (
      this.props.children
    );
  }
}

export const Dock = () => (
  <Boundary>
    <PanelInner />
  </Boundary>
);
