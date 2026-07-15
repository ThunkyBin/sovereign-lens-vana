"use client";

import {
  ArrowRight,
  Check,
  ChevronRight,
  Database,
  Download,
  EyeOff,
  Fingerprint,
  Globe2,
  Languages,
  LockKeyhole,
  Menu,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { SiweMessage } from "siwe";

type Language = "en" | "tr";
type FlowState = "idle" | "signing" | "consent" | "waiting" | "ready" | "error";
type Passport = {
  schemaVersion: "1.0";
  generatedAt: string;
  source: "youtube.watch_history";
  sourceRange: { from: string | null; to: string | null };
  sampleSize: number;
  datedSampleSize: number;
  topics: Array<{ topic: string; count: number; score: number }>;
  trends: Array<{ period: string; total: number }>;
  learningPath: Array<{ topic: string; level: string; action: string }>;
  redactedTopics: string[];
};
type OwnershipSummary = {
  status: "pending" | "verified" | "stale";
  creatorAddress: string;
  builderAddress: string;
  builderAcceptance: { signature: string } | null;
  ownership: { relationship: "bilaterally-signed" | "unverified"; onchainRegistration: string };
};

type EthereumProvider = {
  request: (request: { method: string; params?: unknown[] }) => Promise<unknown>;
};

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

const copy = {
  en: {
    navHow: "How it works",
    navPrivacy: "Privacy",
    navInsights: "Insights",
    connect: "Connect wallet",
    demo: "Explore demo",
    eyebrow: "PRIVATE DATA, PRACTICAL VALUE",
    hero: "See the signal in your digital life.",
    sub: "Turn your YouTube activity into a private interest map and a useful learning path. Permissioned by you. Processed for you.",
    trust: "Built on Vana • You control access • Raw history is never stored",
    dataLabel: "Your private interest passport",
    demoBadge: "DEMO PROFILE",
    intro: "A clear picture of what has your attention—and where it could take you next.",
    topInterests: "Top interests",
    trajectory: "Learning trajectory",
    momentum: "Momentum",
    focus: "Focus depth",
    roadmap: "Suggested path",
    redact: "Hide a topic",
    download: "Export profile",
    step1: "Connect privately",
    step1d: "Sign in with your wallet. No seed phrase, no password, no custody.",
    step2: "Choose your data",
    step2d: "Grant revocable access to only your YouTube history through Vana.",
    step3: "Get useful clarity",
    step3d: "See an interest map, trends and a practical learning roadmap.",
    howEyebrow: "SIMPLE BY DESIGN",
    howTitle: "From permission to insight in minutes.",
    privacyTitle: "Private by default. Useful by design.",
    privacyBody: "Your raw activity is processed in memory and never becomes our dataset. Delete derived results anytime.",
    noRaw: "Zero raw-history storage",
    revoke: "Revocable Vana access",
    noClaim: "No airdrop or eligibility claims",
    consentTitle: "Connect your YouTube history?",
    consentBody: "Sovereign Lens requests revocable, read-only access to youtube.watch_history. Raw titles stay transient; only your derived profile may be cached for the stated retention period.",
    approve: "Continue in Vana",
    cancel: "Not now",
    waiting: "Waiting for secure approval…",
    delete: "Delete my profile",
    deleted: "Your local demo profile has been cleared.",
    error: "We couldn’t complete that request. Demo mode is still available.",
    footer: "A privacy-first experiment built with Vana.",
    ownershipEyebrow: "PUBLIC OWNERSHIP",
    ownershipTitle: "One creator identity. One isolated operational signer.",
    creatorRole: "Verified signer of the creator/owner declaration",
    creatorRolePending: "Declared creator identity — verification pending",
    builderRole: "Dedicated Vana operational signer",
    ownershipNote: "The declared creator wallet signed the delegation; the builder countersigns it. No creator private key is stored.",
    ownershipPending: "Public ownership proof is pending or stale. No verified relationship is claimed until both signatures pass.",
    verifyOwnership: "Verify both signatures",
  },
  tr: {
    navHow: "Nasıl çalışır",
    navPrivacy: "Gizlilik",
    navInsights: "İçgörüler",
    connect: "Cüzdanı bağla",
    demo: "Demoyu keşfet",
    eyebrow: "ÖZEL VERİ, GERÇEK FAYDA",
    hero: "Dijital hayatındaki sinyali gör.",
    sub: "YouTube etkinliğini özel bir ilgi haritasına ve faydalı bir öğrenme yoluna dönüştür. İzin senden, kontrol sende.",
    trust: "Vana ile geliştirildi • Erişim senin kontrolünde • Ham geçmiş asla saklanmaz",
    dataLabel: "Özel ilgi pasaportun",
    demoBadge: "DEMO PROFİL",
    intro: "Dikkatini neyin çektiğini ve bunun seni nereye götürebileceğini net biçimde gör.",
    topInterests: "Başlıca ilgi alanları",
    trajectory: "Öğrenme eğilimi",
    momentum: "İvme",
    focus: "Odak derinliği",
    roadmap: "Önerilen yol",
    redact: "Konuyu gizle",
    download: "Profili dışa aktar",
    step1: "Gizlilikle bağlan",
    step1d: "Cüzdanınla imzala. Seed phrase, şifre veya saklama hizmeti yok.",
    step2: "Verini seç",
    step2d: "Vana üzerinden yalnız YouTube geçmişine iptal edilebilir izin ver.",
    step3: "Netlik kazan",
    step3d: "İlgi haritanı, eğilimlerini ve pratik öğrenme rotanı gör.",
    howEyebrow: "BİLİNÇLİ OLARAK SADE",
    howTitle: "İzinden içgörüye dakikalar içinde.",
    privacyTitle: "Varsayılan olarak özel. Tasarımı gereği faydalı.",
    privacyBody: "Ham etkinliğin bellekte işlenir ve veri setimize dönüşmez. Türetilmiş sonuçlarını istediğin an silebilirsin.",
    noRaw: "Sıfır ham geçmiş kaydı",
    revoke: "İptal edilebilir Vana erişimi",
    noClaim: "Airdrop veya uygunluk iddiası yok",
    consentTitle: "YouTube geçmişini bağla?",
    consentBody: "Sovereign Lens, youtube.watch_history için iptal edilebilir salt okunur erişim ister. Ham başlıklar geçicidir; yalnız türetilmiş profil belirtilen saklama süresince önbelleğe alınabilir.",
    approve: "Vana ile devam et",
    cancel: "Şimdi değil",
    waiting: "Güvenli onay bekleniyor…",
    delete: "Profilimi sil",
    deleted: "Yerel demo profilin temizlendi.",
    error: "İstek tamamlanamadı. Demo modu hâlâ kullanılabilir.",
    footer: "Vana ile geliştirilen gizlilik odaklı bir deney.",
    ownershipEyebrow: "KAMUYA AÇIK SAHİPLİK",
    ownershipTitle: "Tek creator kimliği. Ayrı ve izole operasyon imzacısı.",
    creatorRole: "Creator/sahiplik beyanının doğrulanmış imzacısı",
    creatorRolePending: "Beyan edilen creator kimliği — doğrulama bekleniyor",
    builderRole: "Ayrı Vana operasyon imzacısı",
    ownershipNote: "Beyan edilen creator cüzdanı delegasyonu imzaladı; builder bunu karşı-imzalar. Creator private key'i saklanmaz.",
    ownershipPending: "Kamuya açık sahiplik kanıtı bekliyor veya güncel değil. İki imza geçmeden doğrulanmış ilişki iddia edilmez.",
    verifyOwnership: "İki imzayı doğrula",
  },
} as const;

const fixtureTopics = [
  { name: "AI & automation", tr: "Yapay zekâ", score: 92, color: "indigo" },
  { name: "Web3 infrastructure", tr: "Web3 altyapısı", score: 78, color: "copper" },
  { name: "Product design", tr: "Ürün tasarımı", score: 64, color: "violet" },
  { name: "Personal finance", tr: "Kişisel finans", score: 47, color: "slate" },
];

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.message || body?.error || "Request failed");
  return body;
}

export function SovereignLens() {
  const [language, setLanguage] = useState<Language>("en");
  const [flow, setFlow] = useState<FlowState>("idle");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [address, setAddress] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [hiddenTopics, setHiddenTopics] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [passport, setPassport] = useState<Passport | null>(null);
  const [aiOptIn, setAiOptIn] = useState(false);
  const [ownership, setOwnership] = useState<OwnershipSummary | null>(null);
  const t = copy[language];
  const ownershipVerified = ownership?.status === "verified"
    && ownership.ownership.relationship === "bilaterally-signed"
    && Boolean(ownership.builderAcceptance?.signature);

  const topics = useMemo(() => {
    const source = passport
      ? passport.topics.map((item, index) => ({ name: item.topic, tr: item.topic, score: Math.round(item.score), color: ["indigo", "copper", "violet", "slate"][index % 4] }))
      : fixtureTopics;
    return source.filter((topic) => !hiddenTopics.includes(topic.name));
  }, [hiddenTopics, passport]);

  useEffect(() => {
    let active = true;
    void fetch("/creator-proof.json", { cache: "no-store" })
      .then(readJson)
      .then((result) => { if (active) setOwnership(result as OwnershipSummary); })
      .catch(() => { if (active) setOwnership(null); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (flow !== "waiting" || !sessionId) return;
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      try {
        const status = await readJson(
          await fetch(`/api/vana/status?sessionId=${encodeURIComponent(sessionId)}`, {
            cache: "no-store",
          }),
        );
        if (["approved", "complete", "completed"].includes(status.status)) {
          window.clearInterval(timer);
          const data = await readJson(
            await fetch("/api/vana/data", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId, aiOptIn }),
            }),
          ) as { passport?: Passport };
          if (data.passport) setPassport(data.passport);
          setFlow("ready");
          document.querySelector("#insights")?.scrollIntoView({ behavior: "smooth" });
        } else if (["denied", "expired", "revoked"].includes(status.status) || attempts > 60) {
          window.clearInterval(timer);
          setFlow("error");
        }
      } catch {
        if (attempts > 3) {
          window.clearInterval(timer);
          setFlow("error");
        }
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [aiOptIn, flow, sessionId]);

  async function connectWallet() {
    setNotice("");
    if (!window.ethereum) {
      await exploreDemo();
      return;
    }
    setFlow("signing");
    try {
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
      const account = accounts[0];
      const nonceResult = await readJson(await fetch("/api/auth/nonce", { cache: "no-store" }));
      const message = new SiweMessage({
        domain: window.location.host,
        address: account,
        statement: "Sign in to Sovereign Lens. This does not create a transaction.",
        uri: window.location.origin,
        version: "1",
        chainId: Number(
          await window.ethereum.request({ method: "eth_chainId" }),
        ),
        nonce: nonceResult.nonce,
      }).prepareMessage();
      const signature = (await window.ethereum.request({
        method: "personal_sign",
        params: [message, account],
      })) as string;
      await readJson(
        await fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, signature }),
        }),
      );
      setAddress(account);
      setFlow("consent");
    } catch {
      setFlow("error");
    }
  }

  async function startVanaSession() {
    setFlow("waiting");
    try {
      const result = await readJson(
        await fetch("/api/vana/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
      );
      const id = result.sessionId || result.id || result.requestId;
      setSessionId(id);
      const deepLink = result.connectUrl || result.deepLink || result.url || result.approvalUrl;
      if (deepLink && !deepLink.includes("fixture=approved")) {
        window.open(deepLink, "_blank", "noopener,noreferrer");
      }
    } catch {
      setFlow("error");
    }
  }

  async function exploreDemo() {
    setFlow("waiting");
    try {
      await readJson(await fetch("/api/auth/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));
      const created = await readJson(await fetch("/api/vana/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));
      await readJson(await fetch(`/api/vana/status?sessionId=${encodeURIComponent(created.sessionId)}`, { cache: "no-store" }));
      const data = await readJson(await fetch("/api/vana/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: created.sessionId, aiOptIn: false }) })) as { passport?: Passport };
      if (data.passport) setPassport(data.passport);
      setFlow("ready");
      document.querySelector("#insights")?.scrollIntoView({ behavior: "smooth" });
    } catch {
      setFlow("error");
    }
  }

  function exportProfile() {
    const payload = passport ? {
      ...passport,
      topics: passport.topics.filter(({ topic }) => !hiddenTopics.includes(topic)),
      learningPath: passport.learningPath.filter(({ topic }) => !hiddenTopics.includes(topic)),
      redactedTopics: [...new Set([...passport.redactedTopics, ...hiddenTopics])],
      exportVersion: "sovereign-lens/1",
      privacy: { containsRawHistory: false, containsWalletAddress: false },
    } : { schemaVersion: "1.0", generatedAt: new Date().toISOString(), mode: address ? "vana" : "demo", topics: topics.map(({ name, score }) => ({ topic: name, score })), disclaimer: "Interest summary only; not proof of identity or airdrop eligibility." };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "sovereign-lens-profile.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function deleteProfile() {
    try {
      await readJson(await fetch("/api/profile/delete", { method: "DELETE" }));
      setHiddenTopics(fixtureTopics.map((topic) => topic.name));
      setPassport(null);
      setAddress("");
      setFlow("idle");
      setNotice(t.deleted);
    } catch {
      setNotice(t.error);
    }
  }

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <a className="brand" href="#main" aria-label="Sovereign Lens home">
          <span className="brand-mark" aria-hidden="true"><Fingerprint size={21} /></span>
          <span>Sovereign <strong>Lens</strong></span>
        </a>
        <nav className={mobileMenu ? "nav-links is-open" : "nav-links"} aria-label="Main navigation">
          <a href="#how" onClick={() => setMobileMenu(false)}>{t.navHow}</a>
          <a href="#privacy" onClick={() => setMobileMenu(false)}>{t.navPrivacy}</a>
          <a href="#insights" onClick={() => setMobileMenu(false)}>{t.navInsights}</a>
        </nav>
        <div className="nav-actions">
          <button className="language-button" onClick={() => setLanguage(language === "en" ? "tr" : "en")} aria-label="Change language">
            <Languages size={16} /> {language === "en" ? "TR" : "EN"}
          </button>
          <button className="button button-small" onClick={connectWallet} disabled={flow === "signing"}>
            <Wallet size={16} /> {address ? `${address.slice(0, 5)}…${address.slice(-4)}` : t.connect}
          </button>
          <button className="menu-button" aria-label="Toggle navigation" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X /> : <Menu />}</button>
        </div>
      </header>

      <main id="main">
        <section className="hero-section">
          <div className="hero-glow" aria-hidden="true" />
          <div className="hero-copy">
            <p className="eyebrow"><span />{t.eyebrow}</p>
            <h1>{t.hero}</h1>
            <p className="hero-subtitle">{t.sub}</p>
            <div className="hero-actions">
              <button className="button button-primary" onClick={connectWallet} disabled={flow === "signing"}>
                {flow === "signing" ? <RefreshCw className="spin" size={18} /> : <Wallet size={18} />}
                {t.connect}<ArrowRight size={18} />
              </button>
              <button className="button button-quiet" onClick={exploreDemo}><Play size={17} />{t.demo}</button>
            </div>
            <p className="trust-line"><ShieldCheck size={16} />{t.trust}</p>
          </div>

          <PassportCard language={language} topics={topics.slice(0, 3)} t={t} />
        </section>

        <section className="signal-strip" aria-label="Product principles">
          <div><LockKeyhole /><span>{t.noRaw}</span></div>
          <div><Database /><span>youtube.watch_history</span></div>
          <div><Globe2 /><span>Vana Moksha</span></div>
          <div><Zap /><span>Deterministic insights</span></div>
        </section>

        <section className="ownership-section" aria-labelledby="ownership-title">
          <div className="ownership-heading">
            <p className="eyebrow"><span />{t.ownershipEyebrow}</p>
            <h2 id="ownership-title">{t.ownershipTitle}</h2>
            <p>{ownershipVerified ? t.ownershipNote : t.ownershipPending}</p>
            <a className="button button-quiet" href="/creator-proof"><ShieldCheck size={17}/>{t.verifyOwnership}</a>
          </div>
          <div className="ownership-grid">
            <article><Fingerprint/><div><small>{ownershipVerified ? t.creatorRole : t.creatorRolePending}</small><code>{ownership?.creatorAddress ?? "Loading…"}</code></div><strong>{ownershipVerified ? "EIP-191 SIGNATURE VERIFIED" : "NOT VERIFIED"}</strong></article>
            <article><LockKeyhole/><div><small>{t.builderRole}</small><code>{ownership?.builderAddress ?? "Loading…"}</code></div><strong>{ownershipVerified ? "COUNTERSIGNED" : "NOT VERIFIED"}</strong></article>
          </div>
          <p className="onchain-note">Vana on-chain registration release snapshot: {ownership?.ownership.onchainRegistration ?? "checking"}. No on-chain creator-owner claim is made yet.</p>
        </section>

        <section className="how-section" id="how">
          <div className="section-heading">
            <p className="eyebrow"><span />{t.howEyebrow}</p>
            <h2>{t.howTitle}</h2>
          </div>
          <div className="steps-grid">
            {[
              ["01", Fingerprint, t.step1, t.step1d],
              ["02", Database, t.step2, t.step2d],
              ["03", Sparkles, t.step3, t.step3d],
            ].map(([number, Icon, title, body]) => (
              <article className="step-card" key={String(number)}>
                <div className="step-number">{String(number)}</div>
                <div className="step-icon"><Icon size={22} /></div>
                <h3>{String(title)}</h3><p>{String(body)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="insights-section" id="insights">
          <div className="insights-copy">
            <p className="eyebrow"><span />{t.dataLabel}</p>
            <h2>{t.intro}</h2>
            <p>{passport?.sampleSize ?? 48} signals · {passport?.trends.length ?? 12} periods · {address ? "Vana profile" : t.demoBadge}</p>
            <div className="insight-actions">
              <button className="button button-primary" onClick={exportProfile} disabled={!topics.length}><Download size={17} />{t.download}</button>
              <button className="button button-danger" onClick={deleteProfile}><Trash2 size={16} />{t.delete}</button>
            </div>
            {notice && <p className="notice" role="status">{notice}</p>}
          </div>
          <div className="dashboard-card">
            <div className="dashboard-head"><div><span className="micro-label">{t.trajectory}</span><strong>+28%</strong></div><span className="live-dot">PRIVATE</span></div>
            <TrendChart />
            <div className="metrics-row">
              <div><span>{t.momentum}</span><strong>High</strong></div>
              <div><span>{t.focus}</span><strong>7.4 / 10</strong></div>
              <div><span>{t.roadmap}</span><strong>3 steps</strong></div>
            </div>
            <div className="topic-list">
              <span className="micro-label">{t.topInterests}</span>
              {topics.map((topic) => <TopicRow key={topic.name} topic={topic} language={language} onHide={() => setHiddenTopics([...hiddenTopics, topic.name])} hideLabel={t.redact} />)}
              {!topics.length && <p className="empty-state">Profile cleared. Connect your data to create a new map.</p>}
            </div>
          </div>
        </section>

        <section className="privacy-section" id="privacy">
          <div className="privacy-visual" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="privacy-core"><ShieldCheck size={34} /></div></div>
          <div className="privacy-copy"><p className="eyebrow"><span />PRIVACY CENTER</p><h2>{t.privacyTitle}</h2><p>{t.privacyBody}</p>
            <ul><li><Check />{t.noRaw}</li><li><Check />{t.revoke}</li><li><Check />{t.noClaim}</li></ul>
          </div>
        </section>
      </main>

      <footer><div className="brand"><span className="brand-mark"><Fingerprint size={18} /></span><span>Sovereign <strong>Lens</strong></span></div><p>{t.footer}</p><div><a href="/creator-proof">Creator proof</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support">Support</a></div></footer>

      {(flow === "consent" || flow === "waiting" || flow === "error") && (
        <div className="modal-backdrop" role="presentation">
          <section className="consent-modal" role="dialog" aria-modal="true" aria-labelledby="consent-title">
            {flow === "waiting" ? <><div className="modal-icon"><RefreshCw className="spin" /></div><h2 id="consent-title">{t.waiting}</h2><p>Keep this window open while Vana confirms your permission.</p></> : flow === "error" ? <><div className="modal-icon error-icon"><X /></div><h2 id="consent-title">Connection paused</h2><p>{t.error}</p><button className="button button-primary full" onClick={exploreDemo}>{t.demo}</button><button className="text-button" onClick={() => setFlow("idle")}>{t.cancel}</button></> : <><div className="modal-icon"><Database /></div><span className="micro-label">youtube.watch_history · READ ONLY · REVOCABLE</span><h2 id="consent-title">{t.consentTitle}</h2><p>{t.consentBody}</p><div className="permission-row"><ShieldCheck /><div><strong>Controlled by you</strong><span>Revoke access anytime in Vana.</span></div></div><label className="permission-row"><input type="checkbox" checked={aiOptIn} onChange={(event) => setAiOptIn(event.target.checked)} /><div><strong>Optional AI summary</strong><span>Only aggregate topic scores leave the analysis step.</span></div></label><button className="button button-primary full" onClick={startVanaSession}>{t.approve}<ChevronRight size={18} /></button><button className="text-button" onClick={() => setFlow("idle")}>{t.cancel}</button></>}
          </section>
        </div>
      )}
    </div>
  );
}

function PassportCard({ language, topics, t }: { language: Language; topics: typeof fixtureTopics; t: (typeof copy)[Language] }) {
  return <div className="passport-card" aria-label={t.dataLabel}><div className="card-grid" aria-hidden="true" /><div className="passport-top"><div className="lens-symbol"><span /></div><span className="demo-pill">{t.demoBadge}</span></div><div className="passport-copy"><span className="micro-label">SOVEREIGN LENS / 001</span><h2>{t.dataLabel}</h2><p>{t.intro}</p></div><div className="mini-topics">{topics.map((topic) => <div key={topic.name}><span>{language === "tr" ? topic.tr : topic.name}</span><strong>{topic.score}</strong><div><i style={{ width: `${topic.score}%` }} /></div></div>)}</div><div className="passport-footer"><span><LockKeyhole size={13} /> Locally derived</span><span>12 WEEKS / 48 SIGNALS</span></div></div>;
}

function TrendChart() {
  return <div className="trend-chart" role="img" aria-label="Interest trend increasing by 28 percent over twelve weeks"><div className="chart-grid" /><svg viewBox="0 0 640 150" preserveAspectRatio="none"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b7cf6" stopOpacity=".32"/><stop offset="1" stopColor="#8b7cf6" stopOpacity="0"/></linearGradient></defs><path className="area" d="M0,128 C60,120 70,95 130,102 S220,115 270,76 S345,92 405,51 S490,70 540,31 S605,35 640,13 L640,150 L0,150Z"/><path className="line" d="M0,128 C60,120 70,95 130,102 S220,115 270,76 S345,92 405,51 S490,70 540,31 S605,35 640,13"/><circle cx="640" cy="13" r="5" /></svg><div className="chart-labels"><span>W1</span><span>W4</span><span>W8</span><span>W12</span></div></div>;
}

function TopicRow({ topic, language, onHide, hideLabel }: { topic: (typeof fixtureTopics)[number]; language: Language; onHide: () => void; hideLabel: string }) {
  return <div className="topic-row"><div className={`topic-dot ${topic.color}`} /><span>{language === "tr" ? topic.tr : topic.name}</span><div className="topic-bar"><i style={{ width: `${topic.score}%` }} /></div><strong>{topic.score}</strong><button onClick={onHide} title={hideLabel} aria-label={`${hideLabel}: ${topic.name}`}><EyeOff size={15} /></button></div>;
}
