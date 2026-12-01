import test from "node:test";
import assert from "node:assert/strict";
import {
  fixture,
  request,
  expectStatus,
  input,
  list,
  publish,
  get,
} from "../helpers/fixture.mjs";

test("official trials keep one current link and keep the discussion through pause and reopening", async (t) => {
  const { app, login } = await fixture(t);
  const player = await login("player");
  const operator = await login("operator");
  const create = (data, actor) =>
    request(app, "POST", "/api/v1/operator/ideas", data, actor?.cookie);
  const trial = {
    kind: "trial",
    title: "雨夜试玩片段",
    body: "观察途中有哪些可以操作的物件。",
    spoiler: true,
    version: "v1",
    playUrl: "https://game.example/trial-v1",
    note: "观察触控提示是否清楚。",
    credit: "已同意署名的同学",
  };
  expectStatus(await create(trial), 401);
  expectStatus(await create(trial, player), 403);
  expectStatus(
    await create({ ...trial, playUrl: "http://game.example/trial" }, operator),
    400,
  );
  expectStatus(
    await request(
      app,
      "POST",
      "/api/v1/ideas",
      input({ officialKind: "trial" }),
      player.cookie,
    ),
    400,
  );
  const old = await publish(app, player, { channel: "suggestion" });
  const post = await publish(app, player, { channel: "post" });
  const official = expectStatus(await create(trial, operator), 201).json().idea;
  const url = "/api/v1/ideas/" + official.id;
  assert.deepEqual(
    (await list(app, "?section=community&official=true")).items.map(
      (idea) => idea.id,
    ),
    [official.id],
  );
  assert.ok(
    (await list(app, "?section=community")).items.some(
      (idea) => idea.id === post.id,
    ),
  );
  assert.deepEqual(
    (await list(app, "?section=suggestions")).items.map((idea) => idea.id),
    [old.id],
  );
  assert.equal((await get(app, official.id)).contentHidden, true);
  const updates = async (reveal = true) =>
    expectStatus(
      await request(app, "GET", url + "/updates?reveal=" + reveal),
      200,
    ).json().items;
  assert.deepEqual(await updates(false), []);
  assert.equal((await updates())[0].playUrl, trial.playUrl);
  assert.equal((await updates())[0].credit, trial.credit);
  expectStatus(
    await request(
      app,
      "POST",
      url + "/comments",
      { body: "手机上可以正常操作。" },
      player.cookie,
    ),
    201,
  );
  expectStatus(
    await request(app, "PUT", url + "/like", { liked: true }, player.cookie),
    200,
  );
  const update = (
    status,
    playUrl,
    version,
    expectedRevision,
    actor = operator,
  ) =>
    request(
      app,
      "POST",
      `/api/v1/operator/ideas/${official.id}/updates`,
      { expectedRevision, status, playUrl, version, note: "请查看本轮说明。" },
      actor.cookie,
    );
  expectStatus(
    await update("closed", null, "v1", official.revision, player),
    403,
  );
  const v2Url = "https://game.example/trial-v2";
  const v2 = expectStatus(
    await update("playable", v2Url, "v2", official.revision),
    200,
  ).json().idea;
  assert.deepEqual(
    (await updates()).map((entry) => entry.playUrl),
    [null, v2Url],
  );
  expectStatus(await update("closed", v2Url, "v2", v2.revision), 409);
  expectStatus(await update("closed", null, "v2", official.revision), 409);
  const paused = expectStatus(
    await update("closed", null, "v2", v2.revision),
    200,
  ).json().idea;
  assert.equal(paused.status, "closed");
  assert.equal((await get(app, official.id, undefined, true)).likeCount, 1);
  assert.ok((await updates()).every((entry) => entry.playUrl === null));
  assert.equal(
    expectStatus(
      await request(app, "GET", url + "/comments?reveal=true"),
      200,
    ).json().total,
    1,
  );
  expectStatus(await update("playable", v2Url, "v2", paused.revision), 200);
  assert.deepEqual(
    (await updates()).map((entry) => entry.playUrl),
    [null, null, null, v2Url],
  );
});

test("official guides show version and spoiler scope while announcements need no trial fields", async (t) => {
  const { app, login } = await fixture(t);
  const operator = await login("operator");
  const create = async (data) =>
    expectStatus(
      await request(
        app,
        "POST",
        "/api/v1/operator/ideas",
        data,
        operator.cookie,
      ),
      201,
    ).json().idea;
  const guide = await create({
    kind: "guide",
    title: "解谜攻略",
    body: "这是含剧透的攻略正文。",
    spoiler: true,
    version: "1.0",
  });
  assert.equal(guide.officialKind, "guide");
  assert.equal((await get(app, guide.id)).body, "");
  const updates = expectStatus(
    await request(app, "GET", `/api/v1/ideas/${guide.id}/updates?reveal=true`),
    200,
  ).json();
  assert.equal(updates.items[0].version, "1.0");
  const announcement = await create({
    kind: "announcement",
    title: "维护通知",
    body: "稍后会发布新版本。",
    spoiler: false,
  });
  assert.equal((await get(app, announcement.id)).officialKind, "announcement");
});
