"use client";

// src/v3/flows-lab/flows-lab.tsx — Flows Lab list page, v3 look (design/perfchat-ui-v3/flows-lab.html).
// Same data + actions as the old page: flows come from localStorage (listFlows), duplicate / delete,
// "name your flow" prompt → /flows-lab/new?name=…, templates → /flows-lab/new?template=….
// New: v3 beta banner, coloured tiles, how-it-works strip, templates always visible, tutorial + tips block.
// The builder (/[id]/builder) and test console (/[id]/test) are the old pages.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FlaskConical, Plus, Play, Copy, Trash2, MoreVertical, TestTube2, TrendingUp, PlayCircle, Wand2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { PageHead } from "@/components/ui/page-head";
import { useAuth } from "@/hooks/use-auth";
import type { FlowDefinition, FlowCategory } from "@/lib/flows-lab/types";
import { FLOW_CATEGORIES } from "@/lib/flows-lab/types";
import { listFlows, deleteFlow, duplicateFlow } from "@/lib/flows-lab/storage";
import { FLOW_TEMPLATES, TEMPLATE_ORDER } from "@/lib/flows-lab/templates";
import "@/v3/shared/shared-v3.css";
import "./flows-lab.css";

type Tone = "green" | "blue" | "amber" | "violet" | "rose" | "teal" | "gray";
const CATEGORY_TONE: Record<FlowCategory, Tone> = {
  lead_generation: "green",
  appointment_booking: "blue",
  customer_feedback: "amber",
  order_tracking: "violet",
  support_ticket: "rose",
  product_catalog: "teal",
  custom: "gray",
};
const toneOf = (c: FlowCategory): Tone => CATEGORY_TONE[c] ?? "gray";

interface TutorialVideo { videoId: string | null; title: string; description: string; duration?: string }
const TUTORIAL_VIDEOS: TutorialVideo[] = [
  { videoId: null, title: "Build your first flow", description: "From a blank screen to a working lead form in 5 minutes.", duration: "4:12" },
  { videoId: null, title: "Test and read the answers", description: "Run the phone preview and see each response arrive.", duration: "6:40" },
];
const TIPS = [
  ["Keep each screen short", "Three or four fields per screen finishes more often than one long form."],
  ["Finish with a Submit button", "Every screen needs a clear last action so customers know what happens next."],
  ["Name fields clearly", "Field names become the column names when you export answers."],
  ["Test before you share", "Run it yourself twice. Check the thank-you message and the saved answers."],
] as const;

export function FlowsLabV3() {
  const router = useRouter();
  const { profile } = useAuth();
  const [flows, setFlows] = useState<FlowDefinition[]>([]);
  const [ready, setReady] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [pendingName, setPendingName] = useState("");
  const userId = profile?.id ?? "";

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!userId) return;
    setFlows(listFlows(userId));
    setReady(true);
  }, [userId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const refresh = () => setFlows(listFlows(userId));
  const openPrompt = () => { setPendingName(""); setPromptOpen(true); };
  function confirmPrompt() {
    const t = pendingName.trim();
    if (!t) return;
    setPromptOpen(false);
    router.push(`/flows-lab/new?name=${encodeURIComponent(t)}`);
  }
  function handleDuplicate(id: string) {
    if (duplicateFlow(id)) { toast.success("Flow duplicated"); refresh(); }
  }
  function handleDelete(id: string) {
    if (!confirm("Delete this flow? This can't be undone.")) return;
    deleteFlow(id);
    toast.success("Flow deleted");
    refresh();
  }

  const runs = flows.reduce((s, f) => s + (f.metrics?.started ?? 0), 0);
  const done = flows.reduce((s, f) => s + (f.metrics?.completed ?? 0), 0);

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <div className="fl3-beta v3-rise">
        <span className="ic"><FlaskConical size={20} aria-hidden /></span>
        <div>
          <b>Experimental: Flows Lab</b><span className="bt">BETA</span>
          <p>
            This is an in-progress rebuild of Chat Flows using the WhatsApp Cloud API multi-screen model. Nothing here is live
            to real WhatsApp yet. Flows run in the in-app test console. If this experiment wins on user testing, it replaces
            /journeys and the old Chat Flows go away.
          </p>
        </div>
      </div>

      <PageHead
        title="Flows Lab"
        subtitle="Build, test and iterate on advanced multi-screen WhatsApp Flows."
        actions={<Button onClick={openPrompt}><Plus size={14} /> New flow</Button>}
      />

      <div className="v3-tiles c3">
        <div className="v3-t green"><div className="k"><TestTube2 size={14} aria-hidden /> Total flows</div><div className="v">{flows.length}</div></div>
        <div className="v3-t blue"><div className="k"><Play size={14} aria-hidden /> Test runs</div><div className="v">{runs}</div></div>
        <div className="v3-t violet"><div className="k"><TrendingUp size={14} aria-hidden /> Completions</div><div className="v">{done}</div></div>
      </div>

      <section className="fl3-how">
        <h3>How Flows Lab works</h3>
        <div className="fl3-steps">
          <div className="fl3-step"><i>1</i><div><b>Start from a template</b><span>Pick a ready-made flow below, or start blank and build screen by screen.</span></div></div>
          <div className="fl3-step"><i>2</i><div><b>Arrange your screens</b><span>Drag in questions, quick blocks like a lead form, and finish each screen with a Submit button.</span></div></div>
          <div className="fl3-step"><i>3</i><div><b>Test it live</b><span>Run it in the built-in phone preview and watch every answer land in real time.</span></div></div>
        </div>
      </section>

      <div className="fl3-sect"><h2>Your flows</h2><span>{ready ? `${flows.length} flow${flows.length === 1 ? "" : "s"}` : ""}</span></div>
      {ready && flows.length === 0 ? (
        <div className="v3-card v3-empty" style={{ marginBottom: 24 }}>
          <FlaskConical size={34} aria-hidden style={{ margin: "0 auto 10px", color: "var(--ink-4, var(--ink-3))" }} />
          <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>No flows yet</b>
          Pick a template below or start from scratch.
          <div style={{ marginTop: 14 }}><Button onClick={openPrompt}><Plus size={14} /> Create your first flow</Button></div>
        </div>
      ) : (
        <div className="fl3-grid">
          {flows.map((flow) => (
            <FlowCard key={flow.id} flow={flow} onDuplicate={() => handleDuplicate(flow.id)} onDelete={() => handleDelete(flow.id)} />
          ))}
        </div>
      )}

      <div className="fl3-sect"><h2>Start from a template</h2><span>Ready-made flows you can edit</span></div>
      <div className="fl3-grid">
        {TEMPLATE_ORDER.map((key) => {
          const tpl = FLOW_TEMPLATES[key];
          const cat = FLOW_CATEGORIES.find((c) => c.slug === tpl.category);
          const tone = toneOf(tpl.category);
          return (
            <Link key={key} href={`/flows-lab/new?template=${key}`} className="fl3-card fl3-tpl">
              <div className="top">
                <span className={`fl3-ic ${tone}`}>{cat?.emoji}</span>
                <div className="nm"><b>{tpl.name}</b><span className={`fl3-cat ${tone}`}>{cat?.label}</span></div>
              </div>
              <p className="ds">{tpl.description}</p>
              <div className="ft"><span>{tpl.screens.length} screen{tpl.screens.length === 1 ? "" : "s"}</span><span className="use">Use template →</span></div>
            </Link>
          );
        })}
      </div>

      <div className="fl3-sect"><h2>Tutorials</h2><span>Learn the basics in a few minutes</span></div>
      <div className="fl3-videos">
        {TUTORIAL_VIDEOS.map((v) => (
          <div key={v.title} className="fl3-video">
            <div className="vf">
              {v.videoId ? (
                <iframe src={`https://www.youtube.com/embed/${v.videoId}`} title={v.title} allowFullScreen
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" />
              ) : (
                <span><PlayCircle size={26} aria-hidden /> Video coming soon</span>
              )}
              {v.duration && <em>{v.duration}</em>}
            </div>
            <div className="b"><b>{v.title}</b><p>{v.description}</p></div>
          </div>
        ))}
      </div>
      <div className="fl3-tips">
        {TIPS.map(([t, d], i) => (
          <div key={t} className="fl3-tip"><i>{i + 1}</i><div><b>{t}</b><span>{d}</span></div></div>
        ))}
      </div>

      {promptOpen && (
        <div className="fl3-scrim" onClick={() => setPromptOpen(false)}>
          <div className="fl3-modal" role="dialog" aria-modal="true" aria-labelledby="fl3-nm" onClick={(e) => e.stopPropagation()}>
            <h3 id="fl3-nm">Name your flow</h3>
            <p>You can rename it anytime from the flow list.</p>
            <input
              autoFocus value={pendingName} maxLength={120} placeholder="e.g. Book a demo" aria-label="Flow name"
              onChange={(e) => setPendingName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && pendingName.trim()) confirmPrompt();
                if (e.key === "Escape") setPromptOpen(false);
              }}
            />
            <div className="ft">
              <button type="button" className="fl3-btn" onClick={() => setPromptOpen(false)}>Cancel</button>
              <button type="button" className="fl3-btn pri" disabled={!pendingName.trim()} onClick={confirmPrompt}><Wand2 size={14} /> Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FlowCard({ flow, onDuplicate, onDelete }: { flow: FlowDefinition; onDuplicate: () => void; onDelete: () => void }) {
  const cat = FLOW_CATEGORIES.find((c) => c.slug === flow.category);
  const tone = toneOf(flow.category);
  const started = flow.metrics?.started ?? 0;
  const completed = flow.metrics?.completed ?? 0;
  const rate = started > 0 ? Math.round((completed / started) * 100) : 0;
  return (
    <article className="fl3-card">
      <div className="top">
        <span className={`fl3-ic ${tone}`}>{cat?.emoji}</span>
        <Link href={`/flows-lab/${flow.id}/builder`} className="nm">
          <b>{flow.name}</b><span className={`fl3-cat ${tone}`}>{cat?.label}</span>
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger className="fl3-more" aria-label="More actions"><MoreVertical size={16} /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onDuplicate}><Copy className="mr-2 h-4 w-4" /> Duplicate</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={onDelete}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {flow.description && <p className="ds">{flow.description}</p>}
      <div className="ft">
        <span>{flow.screens.length} screen{flow.screens.length === 1 ? "" : "s"} · {started} runs</span>
        {started > 0 && <span className={rate >= 70 ? "good" : rate >= 40 ? "mid" : ""}>{rate}% complete</span>}
      </div>
      <div className="acts">
        <Link href={`/flows-lab/${flow.id}/builder`} className="fl3-btn">Edit</Link>
        <Link href={`/flows-lab/${flow.id}/test`} className="fl3-btn pri"><Play size={13} /> Test</Link>
      </div>
    </article>
  );
}
