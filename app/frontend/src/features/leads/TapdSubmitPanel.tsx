import { ExternalLink, Send } from "lucide-react";
import { useState } from "react";
import { submitLeadToTapd } from "../../api";
import type { Lead, TapdStoryKey } from "../../types";

const platformOptions = ["PC", "手游", "小游戏"];
const licenseOptions = ["未办理", "办理中", "已有"];
const regionOptions = ["大陆", "港澳台", "日韩", "东南亚", "欧美", "其他"];
const roundOptions = ["首评", "复评", "三评"];
const storyKeys: TapdStoryKey[] = ["达冈", "HOW", "飞鸟", "运营"];

const statusText: Record<string, string> = {
  queued: "排队中：台式机下次轮询时建单",
  submitting: "建单中",
  done: "已提测",
  failed: "提测失败"
};

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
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
  const locked = submission?.status === "queued" || submission?.status === "submitting";
  const title = `【${lead.project}】【${lead.team ?? "缺研发名"}】【${round}】`;

  async function submit() {
    if (!platforms.length) { setMessage("至少选一个平台"); return; }
    if (!window.confirm(`确认提测到 TAPD？\n${title}\n共 4 条需求：达冈、HOW、飞鸟 3 条由脚本建，运营单由 TAPD 系统自动生成。建好后会通知四组评测人员。`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await submitLeadToTapd(lead.id, { round, platforms, completion, license, regions });
      await onRefresh();
      setOpen(false);
      setMessage("已加入提测队列");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "提交失败");
    } finally {
      setBusy(false);
    }
  }

  return <div className="form-section detail-section" data-section="tapd-submit">
    <h3>TAPD 提测</h3>
    {submission && <p className="muted">
      {statusText[submission.status] ?? submission.status} · {submission.round} · {submission.platforms.join("、")}
      {submission.requested_by ? ` · ${submission.requested_by.display_name}` : ""}
      {submission.status === "failed" && submission.error ? `：${submission.error}` : ""}
    </p>}
    {submission?.status === "done" && <div className="chip-list">
      {storyKeys.filter((key) => submission.stories[key]).map((key) => (
        <a className="chip contact-chip-link" key={key} href={submission.stories[key]} target="_blank" rel="noreferrer"><ExternalLink size={12} /><span className="chip-label">{key}</span></a>
      ))}
    </div>}
    {!open && !locked && <button className="ghost-button" type="button" onClick={() => setOpen(true)}>
      <Send size={16} /> {submission?.status === "failed" ? "重新提测" : submission?.status === "done" ? "再次提测" : "提测到 TAPD"}
    </button>}
    {open && !locked && <div className="form-grid two">
      <label className="field"><span>轮次</span><select value={round} onChange={(event) => setRound(event.target.value)}>{roundOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="field"><span>完成度</span><input value={completion} onChange={(event) => setCompletion(event.target.value)} /></label>
      <label className="field"><span>版号</span><select value={license} onChange={(event) => setLicense(event.target.value)}>{licenseOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
      <div className="field"><span>试玩平台</span><div>{platformOptions.map((item) => <label key={item}><input type="checkbox" checked={platforms.includes(item)} onChange={() => setPlatforms(toggle(platforms, item))} /> {item} </label>)}</div></div>
      <div className="field"><span>可代理地区</span><div>{regionOptions.map((item) => <label key={item}><input type="checkbox" checked={regions.includes(item)} onChange={() => setRegions(toggle(regions, item))} /> {item} </label>)}</div></div>
      <div className="field"><span>标题预览</span><strong>{title}</strong></div>
      <div>
        <button className="primary-button" type="button" disabled={busy || !lead.team} onClick={() => void submit()}>{busy ? "提交中…" : "确认提测"}</button>
        <button className="ghost-button" type="button" disabled={busy} onClick={() => setOpen(false)}>取消</button>
      </div>
    </div>}
    {!lead.team && !locked && <p className="muted">缺少研发/团队名，先在「核心复核」里补上团队再提测。</p>}
    {message && <p className="muted">{message}</p>}
  </div>;
}
