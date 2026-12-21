import assert from "node:assert/strict";
import test from "node:test";
import { isIndicator, mergeScripts, savedScript } from "../src/terminal/scripts/scriptLibrary.ts";

const blank = () => ({ id: "new", name: "", code: "starter" });
const remote = { id: "server-1", name: "My EMA", pine_script: "close" };
const cached = { id: "local-1", remoteId: remote.id, name: "Original", saved: "open", code: "open" };
const chart = { id: cached.id, symbol: "BTCUSD", code: "open", hidden: true };

test("loading remote scripts retains independent local files even when names match", () => {
  const local = { id: "legacy", name: remote.name, code: "high", saved: "high" };
  const library = mergeScripts({ files: [local], charts: [] }, [remote], blank);
  assert.deepEqual(library.files[0], local);
  assert.equal(library.files[1].remoteId, remote.id);
  assert.equal(library.files[1].code, remote.pine_script);
  assert.deepEqual(mergeScripts(library, [remote], blank), library);
});

test("refresh updates clean files, preserves edits and leaves chart snapshots unchanged", () => {
  for (const code of ["open", "unsaved"]) {
    const library = mergeScripts({ files: [{ ...cached, code }], charts: [chart] }, [remote], blank);
    assert.deepEqual(library.files, [{
      ...cached, name: remote.name, saved: remote.pine_script, code: code === "open" ? "close" : code,
    }]);
    assert.deepEqual(library.charts, [chart]);
  }
});

test("server deletions clear clean snapshots but recover dirty scripts as local drafts", () => {
  const library = { files: [cached], charts: [chart] };
  assert.deepEqual(mergeScripts(library, [], blank), { files: [blank()], charts: [] });
  const dirty = { ...cached, code: "changed" };
  const merged = mergeScripts({ ...library, files: [dirty] }, [], blank);
  assert.deepEqual(merged.files, [{ id: cached.id, name: cached.name, code: dirty.code }]);
  assert.deepEqual(merged.charts, [chart]);
});

test("a save response links the server ID without replacing edits made during the request", () => {
  const file = savedScript({ ...blank(), code: "new draft" }, remote, "close");
  assert.deepEqual(file, {
    id: "new", remoteId: remote.id, name: remote.name, code: "new draft", saved: "close",
  });
  assert.equal(isIndicator(remote), true);
  assert.equal(isIndicator({ ...remote, pine_script: null }), false);
  assert.equal(isIndicator(null), false);
});
