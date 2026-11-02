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
}: {
  initial?: ToolFields;
  submitLabel: string;
  onSubmit: (fields: ToolFields) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [fields, setFields] = useState(initial);
  const { run, pending, error } = useRunner();
  const set = (patch: Partial<ToolFields>) => setFields((current) => ({ ...current, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => onSubmit(fields))) {
      onCancel();
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-3 sm:grid-cols-2">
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
      <div className="grid grid-cols-2 gap-3">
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
      <div className="sm:col-span-2">
        <Field label={`Short description (${fields.description.length}/${DESCRIPTION_MAX_LENGTH})`}>
          <textarea
            name="description"
            className={inputStyles}
            rows={2}
            value={fields.description}
            maxLength={DESCRIPTION_MAX_LENGTH}
            required
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
        {/* Closing the form while saving would hide the outcome of a save that
            still goes through. */}
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}
