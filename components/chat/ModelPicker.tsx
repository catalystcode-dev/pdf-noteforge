"use client";

import { MODELS, keyOf, parseModel, PROVIDER_IDS, PROVIDERS, type ProviderId } from "@/lib/ai/models.ts";

type Props = {
  value: string;
  onChange: (model: string) => void;
  /** Companies there is an API key for. */
  ready: ProviderId[];
  more: string[];
  className?: string;
  label?: string;
};

/** Every model of every company. The ones without a key are shown, but can't be picked. */
export function ModelPicker({ value, onChange, ready, more, className, label = "AI model" }: Props) {
  return (
    <select className={className} value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} title={label}>
      {PROVIDER_IDS.map((provider) => {
        const hasKey = ready.includes(provider);
        const own = more.map(parseModel).filter((model) => model?.provider === provider && !model.known);
        return (
          <optgroup key={provider} label={`${PROVIDERS[provider].assistant}${hasKey ? "" : " (add a key in Settings)"}`}>
            {MODELS.filter((model) => model.provider === provider).map((model) => (
              <option key={model.id} value={keyOf(model)} disabled={!hasKey}>
                {model.name}
              </option>
            ))}
            {own.map((model) => (
              <option key={model!.id} value={keyOf(model!)} disabled={!hasKey}>
                {model!.id}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}
