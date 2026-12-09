import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  HelpCircle, Search, Play, RotateCcw, ChevronRight, ChevronLeft, X, BookOpen,
} from 'lucide-react';
import { learningAPI } from '../api/axios';

function isVisible(el) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}

function discoverVisibleControls(guideSteps = []) {
  const resolved = [];
  const seenEls = new Set();

  for (const st of guideSteps) {
    const el = st.selector ? document.querySelector(st.selector) : null;
    if (el && isVisible(el)) {
      seenEls.add(el);
      resolved.push({ ...st, _el: el });
    }
  }

  // Dynamically scan visible interactive buttons/selects inside <main> if guide has few live matches
  const mainEl = document.querySelector('main');
  if (mainEl) {
    const candidates = mainEl.querySelectorAll('button, select, [data-tour]');
    for (const el of candidates) {
      if (resolved.length >= 6) break;
      if (seenEls.has(el) || !isVisible(el)) continue;
      const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim().replace(/\s+/g, ' ');
      if (!label || label.length > 42 || /^(cancel|close|skip)$/i.test(label)) continue;
      seenEls.add(el);
      resolved.push({
        id: `dyn-${resolved.length}`,
        title: label,
        description: `Click or interact with "${label}" to perform this action on the current page.`,
        purpose: 'Quick page action',
        expectedResult: 'Updates the current view or opens the action dialog.',
        permissionRequired: 'Role-based access',
        _el: el,
      });
    }
  }

  return resolved.length ? resolved : guideSteps;
}

export default function LearningSystem() {
  const location = useLocation();
  const qc = useQueryClient();
  const [panelOpen, setPanelOpen] = useState(false);
  const [tab, setTab] = useState('page');
  const [search, setSearch] = useState('');
  const [walkthroughSteps, setWalkthroughSteps] = useState(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [highlightRect, setHighlightRect] = useState(null);

  const { data } = useQuery({
    queryKey: ['learning-bundle'],
    queryFn: () => learningAPI.getGuides(),
    staleTime: 60_000,
  });

  const bundle = data?.data?.data;
  const progress = bundle?.progress;
  const guides = bundle?.guides || [];
  const faqs = bundle?.faqs || [];
  const currentGuide = guides.find((g) => location.pathname.startsWith(g.route)) || guides[0];

  const progressMutation = useMutation({
    mutationFn: (payload) => learningAPI.updateProgress(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['learning-bundle'] }),
  });

  const measureHighlight = useCallback(() => {
    if (!walkthroughSteps || !walkthroughSteps[stepIdx]) {
      setHighlightRect(null);
      return;
    }
    const step = walkthroughSteps[stepIdx];
    const el = (step._el && document.contains(step._el)) ? step._el : (step.selector ? document.querySelector(step.selector) : null);
    if (el && isVisible(el)) {
      const r = el.getBoundingClientRect();
      const top = Math.max(4, r.top - 5);
      const left = Math.max(4, r.left - 5);
      const width = Math.min(r.width + 10, window.innerWidth - left - 4);
      const height = Math.min(r.height + 10, window.innerHeight - top - 4);
      setHighlightRect({ top, left, width, height });
    } else {
      setHighlightRect(null);
    }
  }, [walkthroughSteps, stepIdx]);

  useEffect(() => {
    if (!walkthroughSteps || !walkthroughSteps[stepIdx]) {
      setHighlightRect(null);
      return;
    }
    const step = walkthroughSteps[stepIdx];
    const el = (step._el && document.contains(step._el)) ? step._el : (step.selector ? document.querySelector(step.selector) : null);
    const mainEl = document.querySelector('main');
    if (el && mainEl && mainEl.contains(el)) {
      el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' });
    }
    const raf = requestAnimationFrame(measureHighlight);
    return () => cancelAnimationFrame(raf);
  }, [walkthroughSteps, stepIdx, location.pathname, measureHighlight]);

  useEffect(() => {
    if (!walkthroughSteps) return undefined;
    window.addEventListener('resize', measureHighlight);
    window.addEventListener('scroll', measureHighlight, true);
    return () => {
      window.removeEventListener('resize', measureHighlight);
      window.removeEventListener('scroll', measureHighlight, true);
    };
  }, [walkthroughSteps, measureHighlight]);

  const startTour = (steps) => {
    const liveSteps = discoverVisibleControls(steps?.length ? steps : (currentGuide?.steps || []));
    if (!liveSteps.length) return;
    setPanelOpen(false);
    setWalkthroughSteps(liveSteps);
    setStepIdx(0);
  };

  const finishTour = (skipped = false) => {
    const routeKey = currentGuide?.route || location.pathname;
    progressMutation.mutate({
      firstLoginCompleted: true,
      ...(skipped ? { skipTour: routeKey } : { completeTour: routeKey }),
    });
    setWalkthroughSteps(null);
    setHighlightRect(null);
  };

  const restartAllTutorials = () => {
    progressMutation.mutate({ reset: true });
    startTour(currentGuide?.steps);
  };

  const filteredGuides = guides.filter((g) =>
    !search || `${g.title} ${g.summary} ${g.module}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredFaqs = faqs.filter((f) =>
    !search || `${f.question} ${f.answer} ${f.category}`.toLowerCase().includes(search.toLowerCase())
  );

  const activeStep = walkthroughSteps?.[stepIdx];

  // Position compact tooltip near the highlighted element, always clamped inside viewport
  const tooltipStyle = (() => {
    const TOOLTIP_W = 320;
    const TOOLTIP_H = 225;
    if (!highlightRect) return { bottom: 24, right: 24 };
    const spaceBelow = window.innerHeight - (highlightRect.top + highlightRect.height);
    const rawTop = spaceBelow > TOOLTIP_H + 16
      ? highlightRect.top + highlightRect.height + 12
      : highlightRect.top - TOOLTIP_H - 12;
    const top = Math.min(Math.max(16, rawTop), Math.max(16, window.innerHeight - TOOLTIP_H - 16));
    const left = Math.min(Math.max(16, highlightRect.left), Math.max(16, window.innerWidth - TOOLTIP_W - 16));
    return { top, left };
  })();

  return (
    <>
      <button
        type="button"
        data-tour="help-button"
        onClick={() => setPanelOpen((o) => !o)}
        className="btn-ghost relative flex items-center gap-1.5 text-sm font-medium text-gray-600"
        title="Quick Help & Interactive Walkthrough"
      >
        <HelpCircle className="h-5 w-5" />
        <span className="hidden md:inline">Help</span>
        {bundle?.hasNewFeatures && (
          <span className="h-2 w-2 rounded-full bg-primary-600" title="Updated guide available" />
        )}
      </button>

      {/* Compact Top-Right Help Popover (portaled to body to escape header backdrop-filter) */}
      {panelOpen && createPortal(
        <div className="fixed inset-0 z-50" onClick={() => setPanelOpen(false)}>
          <div
            className="fixed right-4 top-16 z-10 flex max-h-[72vh] w-[22rem] flex-col rounded-xl border border-gray-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary-600" />
                <span className="text-sm font-bold text-gray-900">Quick Help</span>
              </div>
              <button type="button" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" onClick={() => setPanelOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex border-b border-gray-100 px-4 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab('page')}
                className={`border-b-2 px-3 py-2 ${tab === 'page' ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500'}`}
              >
                This Page
              </button>
              <button
                type="button"
                onClick={() => setTab('search')}
                className={`border-b-2 px-3 py-2 ${tab === 'search' ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500'}`}
              >
                Search & FAQ
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4 text-xs">
              {tab === 'page' ? (
                <>
                  {currentGuide && (
                    <div className="rounded-lg bg-gray-50 p-3">
                      <p className="font-semibold text-gray-900">{currentGuide.module}: {currentGuide.title}</p>
                      <p className="mt-1 text-gray-600">{currentGuide.summary}</p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button type="button" className="btn-primary flex-1 py-1.5 text-xs" onClick={() => startTour(currentGuide?.steps)}>
                      <Play className="h-3.5 w-3.5" /> Start Live Tour
                    </button>
                    <button type="button" className="btn-secondary px-2.5 py-1.5 text-xs" onClick={restartAllTutorials} title="Reset tutorial progress">
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {currentGuide?.steps?.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Key Controls</p>
                      {currentGuide.steps.map((st, i) => (
                        <div key={st.id || i} className="rounded-md border border-gray-100 p-2">
                          <p className="font-semibold text-gray-800">{i + 1}. {st.title}</p>
                          <p className="mt-0.5 text-gray-600">{st.description}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-gray-400" />
                    <input
                      className="input py-1.5 pl-8 text-xs"
                      placeholder="Search guides & FAQs..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    {filteredGuides.map((g) => (
                      <div key={g.route} className="rounded-md border border-gray-100 p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-gray-800">{g.module}</span>
                          {progress?.completedTours?.includes(g.route) && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">Done</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-gray-600">{g.summary}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {filteredFaqs.map((f) => (
                      <details key={f.id} className="rounded-md border border-gray-100 p-2">
                        <summary className="cursor-pointer font-semibold text-gray-800">{f.question}</summary>
                        <p className="mt-1 text-gray-600">{f.answer}</p>
                      </details>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Dynamic Spotlight Walkthrough Overlay (portaled to body) */}
      {activeStep && createPortal(
        <div className="fixed inset-0 z-50">
          <div className={highlightRect ? 'fixed inset-0 bg-transparent' : 'fixed inset-0 bg-slate-950/55'} onClick={() => finishTour(true)} />
          {highlightRect && (
            <div
              className="pointer-events-none fixed rounded-lg ring-2 ring-primary-500 transition-all duration-150"
              style={{
                top: highlightRect.top,
                left: highlightRect.left,
                width: highlightRect.width,
                height: highlightRect.height,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.52)',
              }}
            />
          )}
          <div
            data-tour-tooltip="true"
            className="fixed z-10 w-80 rounded-xl border border-gray-200 bg-white p-4 shadow-2xl"
            style={tooltipStyle}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-primary-600">
                  Step {stepIdx + 1} of {walkthroughSteps.length}
                </span>
                <h3 className="text-sm font-bold text-gray-900">{activeStep.title}</h3>
              </div>
              <button type="button" className="text-xs text-gray-400 hover:text-gray-600" onClick={() => finishTour(true)}>
                Skip
              </button>
            </div>
            <p className="mt-1.5 text-xs text-gray-700">{activeStep.description}</p>
            <p className="mt-2 rounded bg-gray-50 px-2.5 py-1.5 text-[11px] text-gray-600">
              <strong>Result:</strong> {activeStep.expectedResult}
            </p>
            <div className="mt-3 flex items-center justify-between">
              <button
                type="button"
                className="btn-secondary px-2.5 py-1 text-xs"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Back
              </button>
              {stepIdx < walkthroughSteps.length - 1 ? (
                <button type="button" className="btn-primary px-2.5 py-1 text-xs" onClick={() => setStepIdx((i) => i + 1)}>
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button type="button" className="btn-primary px-2.5 py-1 text-xs" onClick={() => finishTour(false)}>
                  Done
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
