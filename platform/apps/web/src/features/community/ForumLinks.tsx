import type { ForumConfig } from "@755/contracts";
import { Icon } from "../../components/Icon";

export function ForumLinks({
  config,
  loading,
  onArchive,
}: {
  config: ForumConfig | null;
  loading: boolean;
  onArchive: () => void;
}) {
  const resources = [
    {
      label: "创意投稿",
      info: "分享构想、素材或合作意向",
      url: config?.creativityUrl,
      icon: "note",
    },
    {
      label: "试玩反馈",
      info: "报告卡关、丢档和运行故障",
      url: config?.feedbackUrl,
      icon: "flag",
    },
    {
      label: "加入社群",
      info: "7:55｜浙大校园共创站",
      url: config?.groupUrl,
      icon: "chat",
    },
  ] as const;
  return (
    <aside
      className="forum-resources"
      id="participate"
      aria-labelledby="participate-title"
    >
      <h3 id="participate-title">参与共创</h3>
      <ul>
        {resources.map(({ label, info, url, icon }) => {
          const group = label === "加入社群";
          return (
            <li key={label}>
              {url ? (
                <a
                  className="resource-link"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name={icon} size={18} />
                  <span>
                    <strong>{label} ↗</strong>
                    <small>{info}</small>
                  </span>
                </a>
              ) : (
                <div className="resource-link">
                  <Icon name={icon} size={18} />
                  <span>
                    <strong>{label}</strong>
                    <small>
                      {group && config?.groupContact
                        ? `小助手微信：${config.groupContact}`
                        : loading
                          ? "正在连接…"
                          : config
                            ? "待开放"
                            : "暂时无法读取"}
                    </small>
                  </span>
                </div>
              )}
              {group && url && config?.groupContact && (
                <p className="resource-contact">
                  小助手微信：{config.groupContact}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <button className="text-button resource-archive" onClick={onArchive}>
        查看往期建议 →
      </button>
    </aside>
  );
}
