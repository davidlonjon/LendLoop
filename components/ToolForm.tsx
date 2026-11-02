"use client";

import { useAction, useMutation } from "convex/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  CATEGORIES,
  CONDITIONS,
  DESCRIPTION_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  type Category,
  type Condition,
} from "@/convex/lib/model";
import { Button, ErrorText, Field, focusOnMount, inputStyles } from "./common";
import { errorMessage } from "./format";
import { preparePhoto } from "./preparePhoto";
import { ToolPhoto } from "./ToolPhoto";
import { useRunner } from "./useRunner";

export type ToolFields = {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  /** A new photo, null to remove the photo, or left out to keep it. */
  photoId?: Id<"_storage"> | null;
};

const blank: ToolFields = { name: "", category: "Power tools", condition: "Good", description: "" };

/**
 * The listing form, for a new tool or an edit. Its limits mirror RULE-006 for
 * convenience; Convex checks them again whatever the form sends.
 */
export function ToolForm({
  initial = blank,
  initialPhotoUrl = null,
  submitLabel,
  onSubmit,
  onCancel,
  onSaved,
}: {
  initial?: ToolFields;
  /** The listing's photo now, shown until another is picked. */
  initialPhotoUrl?: string | null;
  submitLabel: string;
  onSubmit: (fields: ToolFields) => Promise<unknown>;
  onCancel: () => void;
  /** After a save that went through; closes the form by default. */
  onSaved?: () => void;
}) {
  const [fields, setFields] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const { run, pending, error } = useRunner();
  const set = (patch: Partial<ToolFields>) => setFields((current) => ({ ...current, ...patch }));

  // A photo picked here and not yet saved with the listing. Convex deletes it
  // when it is replaced, removed, or left when the form closes; a daily job
  // deletes any it misses (RULE-006).
  const discardUpload = useMutation(api.photos.discardUpload);
  const unsaved = useRef<Id<"_storage"> | null>(null);
  const discard = (photoId: Id<"_storage"> | null) => {
    if (photoId) void discardUpload({ photoId }).catch(() => {});
  };
  useEffect(
    () => () => {
      // The pick at the moment the form closes, hence the ref read here.
      const photoId = unsaved.current;
      if (photoId) void discardUpload({ photoId }).catch(() => {});
    },
    [discardUpload],
  );

  function pickPhoto(photoId: Id<"_storage"> | null) {
    discard(unsaved.current);
    unsaved.current = photoId;
    set({ photoId });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => onSubmit(fields))) {
      unsaved.current = null;
      (onSaved ?? onCancel)();
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <PhotoField
        category={fields.category}
        initialUrl={initialPhotoUrl}
        onChange={pickPhoto}
        onUploading={setUploading}
      />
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
        <Button type="submit" size="lg" disabled={pending || uploading}>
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

/**
 * Picks a photo, redraws it without its hidden details (preparePhoto), and
 * sends it to Convex, which checks its size, its first bytes and that the
 * details are gone before storing it (RULE-005, RULE-006). The preview loads
 * from Convex once it is stored.
 */
function PhotoField({
  category,
  initialUrl,
  onChange,
  onUploading,
}: {
  category: Category;
  initialUrl: string | null;
  onChange: (photoId: Id<"_storage"> | null) => void;
  onUploading: (uploading: boolean) => void;
}) {
  const upload = useAction(api.photos.upload);
  const [preview, setPreview] = useState(initialUrl);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File) {
    setError(null);
    if (!PHOTO_TYPES.includes(file.type)) {
      setError("A photo must be a JPEG, PNG or WebP image.");
      return;
    }
    setUploading(true);
    onUploading(true);
    try {
      let photo: Blob;
      try {
        photo = await preparePhoto(file);
      } catch {
        setError("A photo must be a JPEG, PNG or WebP image.");
        return;
      }
      if (photo.size > PHOTO_MAX_BYTES) {
        setError("Keep the photo to 5 MB or less.");
        return;
      }
      const { photoId, url } = await upload({ bytes: await photo.arrayBuffer() });
      setPreview(url);
      onChange(photoId);
    } catch (problem) {
      setError(errorMessage(problem, "The photo didn't upload. Try again."));
    } finally {
      setUploading(false);
      onUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">
        Photo <span className="font-normal text-muted-foreground">(optional)</span>
      </span>
      <div className="flex items-center gap-4">
        <ToolPhoto
          category={category}
          src={preview}
          alt="The photo you picked"
          className="size-24 shrink-0 rounded-xl"
          iconClassName="size-8"
        />
        <div className="flex flex-col items-start gap-2">
          <input
            ref={input}
            type="file"
            name="photo"
            accept={PHOTO_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void pick(file);
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={uploading}
            onClick={() => input.current?.click()}
          >
            {uploading ? "Uploading…" : preview ? "Change photo" : "Add a photo"}
          </Button>
          {preview && !uploading && (
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                setPreview(null);
                onChange(null);
              }}
            >
              Remove photo
            </Button>
          )}
          <span className="text-xs text-muted-foreground">
            JPEG, PNG or WebP. Hidden details, such as where it was taken, are removed.
          </span>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
