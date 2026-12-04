import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { validateSaveBundle } from "@755/database";

test("save validation preserves the digest and UTF-8 quota accounting of serialized bundles", () => {
  const bundle = {
    bundleVersion: 1,
    stateText: JSON.stringify({
      format: "7-55-godot-native", version: 1, sourceVersion: 36,
      state: { native: { chapter: 1 } },
    }),
    stores: { posts: '["紫金港 🌧️"]', questPostOverrides: "{}" },
    assets: [],
    summary: { chapter: 1, task: "回到宿舍" },
  };
  const previous = JSON.stringify(bundle);
  const checked = validateSaveBundle(bundle);
  assert.deepEqual(checked, {
    sourceVersion: 36,
    digest: createHash("sha256").update(previous).digest("hex"),
    bytes: Buffer.byteLength(previous),
  });
  assert.ok(checked.bytes > previous.length);
});
