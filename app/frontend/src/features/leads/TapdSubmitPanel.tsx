import { ExternalLink, Send } from "lucide-react";
import { useState } from "react";
import { submitLeadToTapd } from "../../api";
import type { Lead, TapdStoryKey } from "../../types";
import "./tapd-submit.css";

const platformOptions = ["PC", "手游", "小游戏"];
const licenseOptions = ["未办理", "办理中", "已有"];
const regionOptions = ["大陆", "港澳台", "日韩", "东南亚", "欧美", "其他"];
const roundOptions = ["首评", "复评", "三评"];
const completionPresets = ["demo", "测试版", "正式版"];
const storyKeys: TapdStoryKey[] = ["达冈", "HOW", "飞鸟", "运营"];

const statusText: Record<string, string> = {
  queued: "排队中",
  submitting: "建单中",
  done: "已提测",
  failed: "提测失败"
};
const statusHint: Record<string, string> = {
  queued: "台式机约 1 分钟内自动建单（需台式机开机在线），完成后企微通知",
  submitting: "正在 TAPD 建单，通常 1～2 分钟"
};

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function ChoiceGroup({ label, options, selected, onPick, multiple = false }: {
  label: string;
  options: string[];
  selected: string[];
  onPick: (value: string) => void;
  multiple?: boolean;
}) {
  return <div className="tapd-field">
    <span className="tapd-label">{label}{multiple && <em>可多选</em>}</span>
    <div className={multiple ? "tapd-pills" : "tapd-segmented"} role={multiple ? "group" : "radiogroup"} aria-label={label}>
      {options.map((item) => {
        const on = selected.includes(item);
        return <button
          key={item}
          type="button"
          className={on ? "active" : ""}
          aria-pressed={multiple ? on : undefined}
          role={multiple ? undefined : "radio"}
          aria-checked={multiple ? undefined : on}
          onClick={() => onPick(item)}
        >{item}</button>;
      })}
    </div>
  </div>;
}

export function TapdSubmitPanel({ lead, onRefresh }: { lead: Lead; onRefresh: () => Promise<void> }) {
  const submission = lead.tapd_submission ?? null;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [round, setRound] = useState(submission?.status === "done" ? "复评" : "首评");
  const [platforms, setPlatforms] = useState<string[]>(["PC"]);
  const [completion, setCompletion] = useState("demo");
  const [license, setLicense] = useState("未办理");
  const [regions, setRegions] = useState<string[]>(["大陆"]);
  const [team, setTeam] = useState(lead.team?.trim() ?? "");
  const locked = submission?.status === "queued" || submission?.status === "submitting";
  const teamName = team.trim();
  const title = `【${lead.project}】【${teamName || "待填研发名"}】【${round}】`;

  async function submit() {
    if (!teamName) { setMessage("请先填写研发/团队名"); return; }
    if (!platforms.length) { setMessage("至少选一个平台"); return; }
    if (!window.confirm(`确认提测到 TAPD？\n${title}\n共 4 条需求：达冈、HOW、飞鸟 3 条由脚本建，运营单由 TAPD 系统自动生成。建好后会通知四组评测人员。`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await submitLeadToTapd(lead.id, { round, platforms, completion, license, regions, team: teamName });
      await onRefresh();
      setOpen(false);
      setMessage("已加入提测队列");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "提交失败");
    } finally {
      setBusy(false);
    }
  }

  const tone = submission ? (submission.status === "done" ? "success" : submission.status === "failed" ? "danger" : "warning") : "";

  return <div className="form-section detail-section tapd-panel" data-section="tapd-submit">
    <div className="tapd-head">
      <h3>TAPD 提测</h3>
      {submission && <span className={`tapd-badge ${tone}`}>{statusText[submission.status] ?? submission.status}</span>}
    </div>

    {submission && <div className="tapd-status">
      <p>
        {submission.round} · {submission.platforms.join("、")}
        {submission.requested_by ? ` · ${submission.requested_by.display_name}` : ""}
        {statusHint[submission.status] ? ` · ${statusHint[submission.status]}` : ""}
      </p>
      {submission.status === "failed" && submission.error && <p className="tapd-error">{submission.error}</p>}
      {submission.status === "done" && <div className="tapd-story-links">
        {storyKeys.filter((key) => submission.stories[key]).map((key) => (
          <a key={key} href={submission.stories[key]} target="_blank" rel="noreferrer"><ExternalLink size={12} />{key}</a>
        ))}
      </div>}
    </div>}

    {!open && !locked && <button className="tapd-open-button" type="button" onClick={() => setOpen(true)}>
      <Send size={15} /> {submission?.status === "failed" ? "重新提测" : submission?.status === "done" ? "再次提测" : "提测到 TAPD"}
    </button>}

    {open && !locked && <div className="tapd-form">
      <div className={`tapd-preview ${teamName ? "" : "warn"}`}>
        <span>将创建</span>
        <strong>{title}</strong>
      </div>

      <div className="tapd-field">
        <span className="tapd-label">研发/团队名<em>必填</em></span>
        <div className="tapd-completion">
          <input value={team} onChange={(event) => setTeam(event.target.value)} placeholder="商店页上的开发商，如 XieMiao" aria-required="true" />
        </div>
        {!teamName && <p className="tapd-hint warn">CRM 里还没有团队名，填好后会一并保存到这条项目。</p>}
      </div>

      <ChoiceGroup label="轮次" options={roundOptions} selected={[round]} onPick={setRound} />
      <ChoiceGroup label="试玩平台" options={platformOptions} selected={platforms} onPick={(v) => setPlatforms(toggle(platforms, v))} multiple />

      <div className="tapd-field">
        <span className="tapd-label">完成度</span>
        <div className="tapd-completion">
          <input value={completion} onChange={(event) => setCompletion(event.target.value)} placeholder="如 demo / 测试版 / 正式版" />
          <div className="tapd-pills small">
            {completionPresets.map((item) => <button key={item} type="button" className={completion === item ? "active" : ""} onClick={() => setCompletion(item)}>{item}</button>)}
          </div>
        </div>
      </div>

      <ChoiceGroup label="版号" options={licenseOptions} selected={[license]} onPick={setLicense} />
      <ChoiceGroup label="可代理地区" options={regionOptions} selected={regions} onPick={(v) => setRegions(toggle(regions, v))} multiple />

      <div className="tapd-actions">
        <span className="tapd-note">4 条需求 · 运营单由 TAPD 自动生成</span>
        <div>
          <button className="ghost-button" type="button" disabled={busy} onClick={() => setOpen(false)}>取消</button>
          <button className="primary-button" type="button" disabled={busy || !teamName} onClick={() => void submit()}>{busy ? "提交中…" : "确认提测"}</button>
        </div>
      </div>
    </div>}

    {message && <p className="tapd-hint">{message}</p>}
  </div>;
}
