import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Cpu, Check, CornerDownLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ModelPicker } from "@/components/ModelPicker";
import { invoke, isTauri } from "@/lib/tauri";
import { useProvider, providerLabel } from "@/lib/provider";

interface ModelOption {
  id: string;
  label: string;
  note?: string;
  /** Billed as extra credits on top of the plan (Fable). */
  credits?: boolean;
}

/**
 * The full Anthropic model catalogue exposed to `/model`. Aliases stay at the
 * top for one-tap switching; the grouped families let a power user pin an exact
 * generation. Fable is flagged because it draws on paid credits, not the plan.
 */
const MODEL_GROUPS: { group: string; models: ModelOption[] }[] = [
  {
    group: "Quick switch",
    models: [
      { id: "opus", label: "Opus", note: "Alias · most capable" },
      { id: "sonnet", label: "Sonnet", note: "Alias · balanced default" },
      { id: "haiku", label: "Haiku", note: "Alias · fastest, cheapest" },
      { id: "opusplan", label: "Opus Plan", note: "Opus plans, Sonnet writes" },
    ],
  },
  {
    group: "Fable",
    models: [
      { id: "claude-fable-5", label: "Fable 5", note: "Creative flagship", credits: true },
    ],
  },
  {
    group: "Opus",
    models: [
      { id: "claude-opus-5", label: "Opus 5", note: "Newest Opus" },
      { id: "claude-opus-4-8", label: "Opus 4.8" },
      { id: "claude-opus-4-7", label: "Opus 4.7" },
      { id: "claude-opus-4-6", label: "Opus 4.6" },
      { id: "claude-opus-4-1", label: "Opus 4.1" },
      { id: "claude-opus-4", label: "Opus 4" },
    ],
  },
  {
    group: "Sonnet",
    models: [
      { id: "claude-sonnet-5", label: "Sonnet 5", note: "Newest Sonnet" },
      { id: "claude-sonnet-4-5", label: "Sonnet 4.5" },
      { id: "claude-sonnet-4", label: "Sonnet 4" },
      { id: "claude-3-7-sonnet", label: "Sonnet 3.7" },
    ],
  },
  {
    group: "Haiku",
    models: [
      { id: "claude-haiku-4-5", label: "Haiku 4.5", note: "Newest Haiku" },
      { id: "claude-3-5-haiku", label: "Haiku 3.5" },
    ],
  },
];

/**
 * Per-session model switch — sends `/model <name>` to the live CLI. With a
 * subscription the full Anthropic catalogue is offered; on Ollama/custom
 * providers any model name the endpoint serves can be typed in.
 */
export function ModelMenu({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const provider = useProvider();

  const choose = (id: string) => {
    if (!id.trim()) return;
    if (isTauri()) void invoke("pty_write", { id: sessionId, data: `/model ${id.trim()}\r` });
    setPicked(id.trim());
    setOpen(false);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button size="sm" variant="ghost">
          <Cpu size={13} />
          Model
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          className={`glass elev-2 z-50 rounded-[var(--r-3)] border border-border-strong p-1.5 ${
            provider.kind === "subscription" ? "w-72" : "w-80"
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1">
            <span className="mono-label">Switch model</span>
            <span className="text-[10px] text-text-disabled">{providerLabel(provider.kind)}</span>
          </div>

          {provider.kind === "subscription" ? (
            <div className="flex flex-col">
              <div className="max-h-[340px] overflow-y-auto pr-0.5">
                {MODEL_GROUPS.map((g) => (
                  <div key={g.group} className="mb-0.5">
                    <p className="px-2 pb-0.5 pt-1.5 text-[9px] font-medium uppercase tracking-[0.12em] text-text-disabled">
                      {g.group}
                    </p>
                    {g.models.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => choose(m.id)}
                        className="flex w-full items-center gap-2 rounded-[var(--r-2)] px-2 py-1.5 text-left hover:bg-surface-raised"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-[13px] text-text">
                            {m.label}
                            {m.credits && (
                              <span className="rounded-[var(--r-1)] border border-[color-mix(in_srgb,var(--red)_45%,transparent)] px-1 py-px text-[9px] font-medium text-accent-hover">
                                uses credits
                              </span>
                            )}
                          </p>
                          {m.note && <p className="truncate text-[11px] text-text-muted">{m.note}</p>}
                        </div>
                        {picked === m.id && <Check size={13} className="shrink-0 text-text" />}
                      </button>
                    ))}
                  </div>
                ))}
              </div>

              <div className="mt-1 flex items-center gap-1.5 border-t border-border px-1 pt-1.5">
                <input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && choose(custom)}
                  placeholder="…or type any model id"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-[var(--r-1)] border border-border bg-bg px-2 py-1.5 font-mono text-[11px] text-text outline-none placeholder:text-text-disabled focus:border-border-hover"
                />
                <button
                  onClick={() => choose(custom)}
                  disabled={!custom.trim()}
                  className="text-text-muted hover:text-text disabled:opacity-40"
                  aria-label="Switch"
                >
                  <CornerDownLeft size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 px-1 pb-1">
              {provider.model && (
                <button
                  onClick={() => choose(provider.model)}
                  className="flex w-full items-center gap-2 rounded-[var(--r-2)] px-2 py-1.5 text-left hover:bg-surface-raised"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[12px] text-text">{provider.model}</p>
                    <p className="text-[11px] text-text-muted">Provider default</p>
                  </div>
                  {picked === provider.model && <Check size={13} className="text-text" />}
                </button>
              )}

              {/* live catalog: everything the connected backend serves */}
              <ModelPicker config={provider} value={picked ?? provider.model} onPick={choose} maxHeight={200} />

              <div className="flex items-center gap-1.5">
                <input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && choose(custom)}
                  placeholder="…or type any model id"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-[var(--r-1)] border border-border bg-bg px-2 py-1.5 font-mono text-[11px] text-text outline-none placeholder:text-text-disabled focus:border-border-hover"
                />
                <button
                  onClick={() => choose(custom)}
                  disabled={!custom.trim()}
                  className="text-text-muted hover:text-text disabled:opacity-40"
                  aria-label="Switch"
                >
                  <CornerDownLeft size={14} />
                </button>
              </div>
              <p className="px-1 text-[10px] leading-snug text-text-disabled">
                Small models may struggle with agentic tool use — prefer 64k+ context coding models.
              </p>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
