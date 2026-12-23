"use client";

import { useEffect, useRef, useState } from "react";
import { C, TOP } from "@/lib/theme";
import { useStore } from "@/lib/store";
import { Cover, Overlay, StarPicker, TypeBadge } from "../ui";
import type { Release } from "@/lib/types";

export function RateScreen({
  release,
  initialRating,
  initialReview,
  editing,
  onBack,
  onSave,
  onSaved,
  onAskDelete,
}: {
  release: Release;
  initialRating: number;
  initialReview: string;
  editing: boolean;
  onBack: () => void;
  /** Resolves true only once the entry is really saved. */
  onSave: (rating: number, review: string) => Promise<boolean>;
  onSaved: () => void;
  onAskDelete: () => void;
}) {
  const { settings } = useStore();
  const [rating, setRating] = useState(initialRating);
  const [review, setReview] = useState(initialReview);

  const [saving, setSaving] = useState(false);
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  // Stays open until the result is known, so a failure leaves everything typed in place.
  // Nothing can be changed meanwhile, because a change made now would not be in this save.
  const save = async () => {
    if (saving) return;
    setSaving(true);
    const saved = await onSave(rating, review.trim());
    // Cancelled while saving: the person has moved on, so don't move them again.
    if (!open.current) return;
    setSaving(false);
    if (saved) onSaved();
  };

  return (
    <Overlay>
      <div
        style={{
          flex: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `${TOP}px 16px 8px`,
        }}
      >
        <button
          onClick={onBack}
          style={{
            flex: 1,
            height: 30,
            padding: "0 6px",
            fontWeight: 400,
            fontSize: 13.5,
            lineHeight: 1,
            color: C.w55,
            textAlign: "left",
          }}
        >
          Cancel
        </button>
        <div style={{ flex: "none", fontWeight: 600, fontSize: 15, lineHeight: 1, letterSpacing: "-.02em" }}>
          {editing ? "Edit log" : "New log"}
        </div>
        <button
          onClick={() => void save()}
          disabled={saving}
          style={{
            flex: 1,
            height: 30,
            padding: "0 6px",
            fontWeight: 600,
            fontSize: 13.5,
            lineHeight: 1,
            color: saving ? C.w40 : "#fff",
            textAlign: "right",
          }}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "18px 24px 40px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <Cover release={release} size={132} stripe={6} font={26} border={C.w10} />
        <div
          style={{
            marginTop: 18,
            fontWeight: 600,
            fontSize: 17,
            lineHeight: 1.25,
            letterSpacing: "-.02em",
            textAlign: "center",
          }}
        >
          {release.title}
        </div>
        <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 7 }}>
          <TypeBadge type={release.type} height={15} font={9} />
          <div
            style={{ flex: "none", whiteSpace: "nowrap", fontWeight: 400, fontSize: 13, lineHeight: 1.3, color: C.w45 }}
          >
            {release.artist}
          </div>
        </div>

        <div style={{ marginTop: 26 }}>
          <StarPicker
            value={rating}
            onChange={setRating}
            disabled={saving}
            size={31}
            gap={5}
            halfStars={settings.halfStars}
          />
        </div>

        <div style={{ width: "100%", marginTop: 28 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ fontWeight: 500, fontSize: 10, lineHeight: 1, letterSpacing: ".2em", color: C.w30 }}>
              REVIEW
            </div>
            <div style={{ fontWeight: 400, fontSize: 10, lineHeight: 1, color: C.w24 }}>{review.length}/240</div>
          </div>
          <textarea
            value={review}
            readOnly={saving}
            onChange={(e) => setReview(e.target.value.slice(0, 240))}
            placeholder="One line on how it landed…"
            style={{
              width: "100%",
              boxSizing: "border-box",
              minHeight: 96,
              resize: "none",
              padding: 14,
              borderRadius: 5,
              background: C.w05,
              border: `1px solid ${C.w07}`,
              fontWeight: 400,
              fontSize: 14,
              lineHeight: 1.5,
            }}
          />
        </div>

        {editing ? (
          <button
            onClick={onAskDelete}
            disabled={saving}
            style={{
              width: "100%",
              marginTop: 20,
              height: 41,
              borderRadius: 5,
              border: `1px solid ${C.dangerBorder}`,
              background: "transparent",
              fontWeight: 500,
              fontSize: 13.5,
              lineHeight: 1,
              color: C.danger,
            }}
          >
            Delete
          </button>
        ) : (
          <button
            onClick={() => void save()}
            disabled={saving}
            style={{
              width: "100%",
              marginTop: 20,
              height: 41,
              borderRadius: 5,
              background: C.accent,
              opacity: saving ? 0.5 : 1,
              color: "#fff",
              fontWeight: 600,
              fontSize: 13.5,
              lineHeight: 1,
              letterSpacing: ".02em",
            }}
          >
            {saving ? "Saving…" : "Add to diary"}
          </button>
        )}
      </div>
    </Overlay>
  );
}
