"use client";

import { useState, type FormEvent } from "react";
import {
  CATEGORIES,
  CONDITIONS,
  DESCRIPTION_MAX_LENGTH,
  NAME_MAX_LENGTH,
  type Category,
  type Condition,
} from "@/convex/lib/model";
import { Button, ErrorText, Field, focusOnMount, inputStyles } from "./common";
import { useRunner } from "./useRunner";

export type ToolFields = {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
};

const blank: ToolFields = { name: "", category: "Power tools", condition: "Good", description: "" };

/**
 * The listing form, for a new tool or an edit. Its limits mirror RULE-006 for
 * convenience; Convex checks them again whatever the form sends.
 */
export function ToolForm({
  initial = blank,
  submitLabel,
  onSubmit,
  onCancel,
  onSaved,
}: {
  initial?: ToolFields;
  submitLabel: string;
  onSubmit: (fields: ToolFields) => Promise<unknown>;
  onCancel: () => void;
  /** After a save that went through; closes the form by default. */
  onSaved?: () => void;
}) {
  const [fields, setFields] = useState(initial);
  const { run, pending, error } = useRunner();
  const set = (patch: Partial<ToolFields>) => setFields((current) => ({ ...current, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => onSubmit(fields))) {
      (onSaved ?? onCancel)();
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <Field label="Name">
        <input
          ref={focusOnMount}
          // Not "name", which browsers take for a person's name and autofill.
          name="toolName"
          autoComplete="off"
          className={inputStyles}
          value={fields.name}
          maxLength={NAME_MAX_LENGTH}
          required
          onChange={(e) => set({ name: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Category">
          <select
            name="category"
            className={inputStyles}
            value={fields.category}
            onChange={(e) => set({ category: e.target.value as Category })}
          >
            {CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </Field>
        <Field label="Condition">
          <select
            name="condition"
            className={inputStyles}
            value={fields.condition}
            onChange={(e) => set({ condition: e.target.value as Condition })}
          >
            {CONDITIONS.map((condition) => (
              <option key={condition}>{condition}</option>
            ))}
          </select>
        </Field>
      </div>
      <div>
        <Field label={`Short description (${fields.description.length}/${DESCRIPTION_MAX_LENGTH})`}>
          <textarea
            name="description"
            className={`${inputStyles} h-auto py-2.5 leading-relaxed`}
            rows={4}
            value={fields.description}
            maxLength={DESCRIPTION_MAX_LENGTH}
            required
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="lg" disabled={pending}>
          {submitLabel}
        </Button>
        {/* Closing the form while saving would hide the outcome of a save that
            still goes through. */}
        <Button variant="secondary" size="lg" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
