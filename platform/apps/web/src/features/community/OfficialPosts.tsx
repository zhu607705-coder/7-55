import { useEffect, useState } from "react";
import type { Idea, updatesSchema } from "@755/contracts";
import { api, messageOf } from "../../lib/api";
import { date } from "./model";

export const OFFICIAL_LABELS = {
  trial: "官方试玩",
  announcement: "官方公告",
  guide: "官方攻略",
};
type Updates = ReturnType<typeof updatesSchema.parse>;
type OfficialKind = NonNullable<Idea["officialKind"]>;

const field = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();

export function OfficialPostForm({
  onPublished,
}: {
  onPublished: (idea: Idea) => void;
}) {
  const [kind, setKind] = useState<OfficialKind>("trial");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function publish(form: FormData) {
    const base = {
      title: field(form, "title"),
      body: field(form, "body"),
      spoiler: form.has("spoiler"),
    };
    const version = field(form, "version");
    setBusy(true);
    setError("");
    try {
      const { idea } = await api<{ idea: Idea }>("/operator/ideas", {
        method: "POST",
        body: JSON.stringify(
          kind === "trial"
            ? {
                ...base,
                kind,
                version,
                playUrl: field(form, "playUrl"),
                note: field(form, "note"),
                credit: field(form, "credit"),
              }
            : kind === "guide"
              ? { ...base, kind, version }
              : { ...base, kind },
        ),
      });
      onPublished(idea);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        void publish(new FormData(event.currentTarget));
      }}
    >
      <label>
        帖子类型
        <select
          value={kind}
          disabled={busy}
          onChange={(event) => setKind(event.target.value as OfficialKind)}
        >
          {Object.entries(OFFICIAL_LABELS).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        帖子标题
        <input name="title" required maxLength={100} disabled={busy} />
      </label>
      <label>
        {kind === "trial" ? "片段简介" : "帖子正文"}
        <textarea
          name="body"
          required
          rows={4}
          maxLength={10000}
          disabled={busy}
        />
      </label>
      {kind !== "announcement" && (
        <label>
          {kind === "guide" ? "适用版本" : "试玩版本"}
          <input
            key={kind}
            name="version"
            required
            maxLength={80}
            disabled={busy}
          />
        </label>
      )}
      {kind === "trial" && (
        <>
          <label>
            试玩地址（HTTPS）
            <input
              name="playUrl"
              type="url"
              pattern="https://.+"
              required
              maxLength={2000}
              disabled={busy}
            />
          </label>
          <label>
            本轮测试重点
            <textarea
              name="note"
              required
              rows={3}
              maxLength={3000}
              disabled={busy}
            />
          </label>
          <label>
            经同意的创意署名（选填）
            <input name="credit" maxLength={40} disabled={busy} />
          </label>
        </>
      )}
      <label className="checkbox-field">
        <input name="spoiler" type="checkbox" disabled={busy} />
        <span>含剧透，玩家可选择展开</span>
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-green" disabled={busy}>
        {busy ? "正在发布…" : "发布官方帖"}
      </button>
    </form>
  );
}

export function OfficialDetails({
  idea,
  revealed,
  operator,
  feedbackUrl,
  onChanged,
}: {
  idea: Idea;
  revealed: boolean;
  operator: boolean;
  feedbackUrl: string | null;
  onChanged: () => void;
}) {
  const [updates, setUpdates] = useState<Updates["items"] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState<"playable" | "closed" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoadError("");
    void api<Updates>(`/ideas/${idea.id}/updates?reveal=${revealed}`)
      .then((data) => {
        if (active) setUpdates(data.items);
      })
      .catch((e) => {
        if (active) setLoadError(messageOf(e));
      });
    return () => {
      active = false;
    };
  }, [idea.id, revealed, retry]);
  if (loadError)
    return (
      <div className="inline-notice error" role="alert">
        {loadError}{" "}
        <button className="text-button" onClick={() => setRetry(retry + 1)}>
          重试
        </button>
      </div>
    );
  if (!updates)
    return (
      <p className="form-note" role="status">
        正在读取版本…
      </p>
    );
  const latest = updates.at(-1);
  const previousVersion =
    [...updates].reverse().find((update) => update.version)?.version ?? "";
  const credit = [...updates].reverse().find((update) => update.credit)?.credit;
  if (idea.officialKind === "guide")
    return latest?.version ? (
      <p className="guide-version">适用版本：{latest.version}</p>
    ) : null;

  const available =
    idea.status === "playable" && !idea.moderated && latest?.playUrl;
  const submit = async (form: FormData, status: "playable" | "closed") => {
    setSaving(true);
    setError("");
    try {
      await api(`/operator/ideas/${idea.id}/updates`, {
        method: "POST",
        body: JSON.stringify({
          expectedRevision: idea.revision,
          status,
          note: field(form, "note"),
          playUrl: status === "playable" ? field(form, "playUrl") : null,
          version:
            status === "playable"
              ? field(form, "version")
              : previousVersion || null,
        }),
      });
      setEditing(null);
      onChanged();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="trial-panel" aria-label="片段试玩">
      <div className="trial-heading">
        <h3>片段试玩</h3>
        <span>{previousVersion && `版本 ${previousVersion}`}</span>
      </div>
      {credit && <p className="form-note">创意来源：{credit}</p>}
      {latest && (
        <div className="trial-note">
          <strong>
            {idea.status === "closed" ? "暂停说明" : "本轮测试重点与更新"}
          </strong>
          <p>{latest.note}</p>
        </div>
      )}
      <div className="trial-actions">
        {available ? (
          <a
            className="button button-green"
            href={available}
            target="_blank"
            rel="noreferrer"
          >
            开始试玩 ↗
          </a>
        ) : (
          <span className="trial-unavailable">
            {idea.status === "closed" ? "试玩已暂停" : "试玩暂不可用"}
          </span>
        )}
        {feedbackUrl ? (
          <a
            className="button button-outline"
            href={feedbackUrl}
            target="_blank"
            rel="noreferrer"
          >
            报告故障 ↗
          </a>
        ) : (
          <span className="form-note">试玩反馈问卷待开放</span>
        )}
      </div>
      {previousVersion && (
        <label className="share-fallback">
          片段与版本（反馈时可复制）
          <input
            value={`${idea.title} · ${previousVersion} · ${idea.id.slice(0, 8)}`}
            readOnly
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
      {updates.length > 1 && (
        <details className="trial-history">
          <summary>查看此前更新</summary>
          <ol>
            {updates
              .slice(0, -1)
              .reverse()
              .map((update) => (
                <li key={update.id}>
                  <strong>
                    {update.status === "closed" ? "暂停试玩" : update.version}
                  </strong>{" "}
                  <time>{date(update.createdAt)}</time>
                  <p>{update.note}</p>
                </li>
              ))}
          </ol>
        </details>
      )}
      {operator && !idea.moderated && (
        <div className="trial-operator">
          {editing ? (
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(new FormData(e.currentTarget), editing);
              }}
            >
              {editing === "playable" && (
                <>
                  <label>
                    新版试玩地址（HTTPS）
                    <input
                      name="playUrl"
                      required
                      type="url"
                      pattern="https://.+"
                      maxLength={2000}
                      defaultValue={latest?.playUrl ?? ""}
                      disabled={saving}
                    />
                  </label>
                  <label>
                    试玩版本
                    <input
                      name="version"
                      required
                      maxLength={80}
                      defaultValue={previousVersion}
                      disabled={saving}
                    />
                  </label>
                </>
              )}
              <label>
                {editing === "closed" ? "暂停说明" : "变更说明与本轮测试重点"}
                <textarea
                  name="note"
                  required
                  rows={3}
                  maxLength={3000}
                  disabled={saving}
                />
              </label>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <div className="trial-actions">
                <button className="button button-green" disabled={saving}>
                  {saving ? "正在保存…" : "确认更新"}
                </button>
                <button
                  className="button button-outline"
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setEditing(null);
                    setError("");
                  }}
                >
                  取消
                </button>
              </div>
            </form>
          ) : (
            <div className="trial-actions">
              <button
                className="text-button"
                onClick={() => setEditing("playable")}
              >
                {available ? "更换版本" : "重新开放"}
              </button>
              {available && (
                <button
                  className="text-button danger"
                  onClick={() => setEditing("closed")}
                >
                  暂停试玩
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
