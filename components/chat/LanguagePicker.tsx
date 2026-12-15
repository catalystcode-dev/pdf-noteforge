"use client";

import { inputClass } from "@/components/ui";
import { LANGUAGES, OFTEN_USED } from "@/lib/languages.ts";

/** The entry that opens a field to type in. No language has this name. */
const ANOTHER = "+";
const IN_THE_LIST = new Set(LANGUAGES);

export type LanguageChoice = {
  /** May be one that was typed. Empty when none is chosen. */
  language: string;
  /** The field for another language is open, and `language` may not be finished. */
  typing: boolean;
};

export const NO_LANGUAGE: LanguageChoice = { language: "", typing: false };

type Props = {
  choice: LanguageChoice;
  onChange: (choice: LanguageChoice) => void;
  /** What the entry for "none" says. */
  none: string;
  id?: string;
  /** For a reader of the screen, where no label is next to it. */
  label?: string;
  autoFocus?: boolean;
};

/** Every language in one list, and a field to type one that the list doesn't have. */
export function LanguagePicker({ choice, onChange, none, id, label, autoFocus }: Props) {
  const { language, typing } = choice;
  return (
    <>
      <select
        id={id}
        className={inputClass}
        aria-label={label}
        autoFocus={autoFocus}
        value={typing ? ANOTHER : language}
        onChange={(event) => {
          const another = event.target.value === ANOTHER;
          onChange({ language: another ? "" : event.target.value, typing: another });
        }}
      >
        <option value="">{none}</option>
        {!typing && language !== "" && !IN_THE_LIST.has(language) && <option>{language}</option>}
        <optgroup label="Often used">
          {OFTEN_USED.map((each) => (
            <option key={each}>{each}</option>
          ))}
        </optgroup>
        <optgroup label="All languages">
          {LANGUAGES.map((each) => (
            <option key={each}>{each}</option>
          ))}
        </optgroup>
        <option value={ANOTHER}>Another language…</option>
      </select>
      {typing && (
        <input
          className={inputClass}
          aria-label="Another language"
          placeholder="Type the language"
          value={language}
          maxLength={60}
          spellCheck={false}
          autoComplete="off"
          autoFocus
          onChange={(event) => onChange({ language: event.target.value, typing: true })}
        />
      )}
    </>
  );
}
