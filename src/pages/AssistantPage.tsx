import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Send, ArrowRight, ShieldAlert, Sparkles } from 'lucide-react';
import { usePoolCareStore } from '@/store/usePoolCareStore';
import { SUGGESTED_QUESTIONS, runLocalAssistant, type AssistantAnswer } from '@/lib/assistant';
import { Button, Card, PageHeader, StatusBadge, inputCls } from '@/components/ui/Primitives';

export function AssistantPage() {
  const navigate = useNavigate();
  const store = usePoolCareStore();
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<AssistantAnswer[]>(() => [
    runLocalAssistant('Give me a branch status summary', store, store.settings.activeBranchId),
  ]);

  function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const answer = runLocalAssistant(trimmed, store, store.settings.activeBranchId);
    setHistory((prev) => [answer, ...prev]);
    setQuery('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    ask(query);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Local AI Assistant (Demo)"
        subtitle="Transparent rule-based query engine over your stored fictional records."
        badge={
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <ShieldAlert className="h-3 w-3" />
            Simulated local assistant — no external AI
          </span>
        }
      />

      <Card className="p-4 space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about overdue visits, reading exceptions, renewals, tickets, supplies or revenue..."
            className={`${inputCls} flex-1`}
          />
          <Button type="submit">
            <Send className="h-4 w-4" />
            Run Query
          </Button>
        </form>

        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-sky-600" />
            Suggested industry questions:
          </div>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => ask(q)}
                className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800 hover:bg-sky-100 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200 dark:hover:bg-sky-900 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {history.map((item) => (
          <Card key={item.id} className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-sky-100 p-2 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">{item.query}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Applied filter: {item.appliedFilterLabel}
                  </div>
                </div>
              </div>
              {item.abstained && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Abstained Safely
                </span>
              )}
            </div>

            <p className="text-sm leading-relaxed text-[var(--text-primary)]">{item.summary}</p>

            {item.highlights.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {item.highlights.map((h) => (
                  <div
                    key={h.label}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                      {h.label}
                    </div>
                    <div className="text-base font-bold text-[var(--text-primary)]">{h.value}</div>
                  </div>
                ))}
              </div>
            )}

            {item.records.length > 0 && (
              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Linked stored records ({item.records.length})
                </div>
                <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
                  {item.records.map((r) => (
                    <button
                      key={r.refCode}
                      onClick={() => navigate(r.route)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-[var(--bg-subtle)]/60 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-sky-700 dark:text-sky-400">
                          {r.refCode}
                        </span>{' '}
                        <span className="text-[var(--text-primary)]">{r.title}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={r.status} />
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
