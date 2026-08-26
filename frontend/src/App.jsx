import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowRight, BadgeCheck, BookOpen, Check, ChevronRight, ClipboardCheck,
  Clock3, Database, Fingerprint, FileCheck2, FileLock2, HeartPulse, KeyRound,
  LayoutDashboard, Link2, LockKeyhole, Menu, Network, Plus, RefreshCw, Search,
  Send, ShieldCheck, Siren, Sparkles, Stethoscope, UserRound, Users, Wallet, X,
  Zap
} from "lucide-react";
import { requestAccountChange, connectWallet, CONTRACT_ADDRESS, EXPECTED_CHAIN_ID, getActiveWalletAccount, getBrowserProvider, getContract, switchToExpectedNetwork } from "./lib/contract";

const DEMO_RECORDS = [
  { id: 101, type: "Clinical Summary", patient: "0x7A•••91C2", hash: "sha256:7b9a…c421", uri: "ipfs://encrypted/clinical-summary-01", created: "26 Aug 2026", status: "ACTIVE" },
  { id: 102, type: "Lab Results", patient: "0x7A•••91C2", hash: "sha256:a82d…d9f0", uri: "ipfs://encrypted/lab-results-02", created: "24 Aug 2026", status: "ACTIVE" },
  { id: 103, type: "Imaging Report", patient: "0x7A•••91C2", hash: "sha256:4f31…be72", uri: "ipfs://encrypted/imaging-03", created: "18 Aug 2026", status: "ACTIVE" }
];
const DEMO_PROVIDERS = [
  { address: "0x91D4…AA28", name: "Aster Clinical Network", specialty: "Multi-specialty", verified: true },
  { address: "0x32F1…C81B", name: "Northstar Diagnostics", specialty: "Laboratory", verified: true },
  { address: "0xE4B9…712A", name: "Cura Imaging Center", specialty: "Radiology", verified: false }
];

const short = (a) => a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "Not connected";
const timeAgo = (ts) => {
  if (!ts) return "—";
  const diff = Math.max(0, Date.now() - Number(ts) * 1000);
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

function App() {
  const [section, setSection] = useState("dashboard");
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState(null);
  const [records, setRecords] = useState(DEMO_RECORDS);
  const [providers, setProviders] = useState(DEMO_PROVIDERS);
  const [logs, setLogs] = useState([]);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [recordForm, setRecordForm] = useState({ type: "Clinical Summary", hash: "", uri: "" });
  const [providerForm, setProviderForm] = useState({ organizationHash: "" });
  const [verifyAddress, setVerifyAddress] = useState("");
  const [consentForm, setConsentForm] = useState({ provider: "", recordId: "", purpose: "Continuity of care", expiry: "30", view: true, share: false });
  const [emergencyForm, setEmergencyForm] = useState({ recordId: "", reason: "Critical care handover" });
  const [auditLoaded, setAuditLoaded] = useState(false);

  const live = Boolean(CONTRACT_ADDRESS && account && chainId === EXPECTED_CHAIN_ID);

  const notify = (message) => {
    setToast(message);
    clearTimeout(window.__healthToast);
    window.__healthToast = setTimeout(() => setToast(""), 4200);
  };

  useEffect(() => {
    let disposed = false;

    async function boot() {
      if (!window.ethereum) return;
      try {
        // Deliberately do NOT call eth_requestAccounts on page load.
        // MetaMask may remember a permitted account, but a refresh should not
        // silently turn that remembered permission into a new application session.
        const result = await getActiveWalletAccount();
        if (disposed) return;
        setAccount("");
        setChainId(result.chainId);
      } catch {}
    }

    boot();

    // This is the authoritative account-switch signal from MetaMask.
    // When the user actually selects another account in MetaMask, this event
    // updates the application immediately.
    const onAccounts = (accounts) => {
      const next = accounts?.[0] || "";
      setAccount(next);
      if (next) {
        notify(`MetaMask account changed to ${short(next)}.`);
      } else {
        notify("MetaMask wallet disconnected from HEALTHLEDGER.");
      }
    };

    const onChain = (id) => {
      const nextChain = parseInt(id, 16);
      setChainId(nextChain);
      if (nextChain !== EXPECTED_CHAIN_ID) {
        notify(`MetaMask is on chain ${nextChain}. Switch to Local Hardhat · 31337.`);
      }
    };

    window.ethereum?.on?.("accountsChanged", onAccounts);
    window.ethereum?.on?.("chainChanged", onChain);

    return () => {
      disposed = true;
      window.ethereum?.removeListener?.("accountsChanged", onAccounts);
      window.ethereum?.removeListener?.("chainChanged", onChain);
    };
  }, []);

  async function connect() {
    try {
      const result = await connectWallet();
      setAccount(result.address);
      setChainId(result.chainId);
      notify(result.chainId === EXPECTED_CHAIN_ID ? "Wallet connected to Local Hardhat." : `Wallet connected on chain ${result.chainId}. Switch to 31337 for the demo.`);
      if (result.chainId === EXPECTED_CHAIN_ID && CONTRACT_ADDRESS) refresh();
    } catch (e) { notify(e.shortMessage || e.message || "Wallet connection failed."); }
  }

  async function changeAccount() {
    try {
      const result = await requestAccountChange();

      // MetaMask does not let a dapp directly choose which account is active.
      // If the user has switched the account in MetaMask, accountsChanged will
      // normally update React state automatically. Re-read it here as well.
      if (result.address) setAccount(result.address);
      setChainId(result.chainId);

      if (!result.address) {
        notify("No MetaMask account is currently connected. Open MetaMask and select an account.");
        return;
      }

      if (result.changed) {
        notify(result.chainId === EXPECTED_CHAIN_ID
          ? `Active account changed to ${short(result.address)}.`
          : `Account changed to ${short(result.address)}. Switch to Local Hardhat · 31337.`);
        if (result.chainId === EXPECTED_CHAIN_ID && CONTRACT_ADDRESS) refresh();
      } else {
        notify("MetaMask kept the same active account. Open the MetaMask popup, select the account you want, then return to HEALTHLEDGER. The app will update automatically.");
      }
    } catch (e) {
      notify(e.shortMessage || e.message || "Could not open the MetaMask account selector.");
    }
  }

  async function switchNetwork() {
    try {
      const id = await switchToExpectedNetwork();
      setChainId(id);
      notify(id === EXPECTED_CHAIN_ID ? "Switched to Local Hardhat · chain 31337." : `Connected to chain ${id}.`);
      if (id === EXPECTED_CHAIN_ID && account && CONTRACT_ADDRESS) refresh();
    } catch (e) { notify(e.shortMessage || e.message || "Could not switch MetaMask network."); }
  }

  async function ensureWallet() {
    if (!account) { await connect(); return false; }
    if (chainId !== EXPECTED_CHAIN_ID) { notify("Switch MetaMask to Local Hardhat · chain 31337."); return false; }
    if (!CONTRACT_ADDRESS) { notify("Contract not deployed yet. Run npm run compile and npm run deploy:local."); return false; }
    return true;
  }

  async function refresh() {
    if (!CONTRACT_ADDRESS || !window.ethereum || !account) return;
    try {
      const provider = getBrowserProvider();
      const contract = getContract(provider);
      const ids = await contract.getPatientRecords(account);
      const rows = [];
      for (const id of ids) {
        const r = await contract.getRecord(id);
        rows.push({ id: Number(r.id), type: r.recordType, patient: short(r.patient), hash: r.recordHash, uri: r.encryptedUri, created: new Date(Number(r.createdAt) * 1000).toLocaleDateString(), status: r.active ? "ACTIVE" : "INACTIVE" });
      }
      setRecords(rows);
      setAuditLoaded(false);
      notify(`Synced ${rows.length} on-chain records.`);
    } catch (e) { notify(e.shortMessage || e.message || "Could not read the contract."); }
  }

  async function addRecord(e) {
    e.preventDefault();
    if (!(await ensureWallet())) return;
    if (!recordForm.hash || !recordForm.uri) { notify("Add a cryptographic hash and encrypted URI/CID."); return; }
    setBusy(true);
    try {
      const { signer } = await connectWallet();
      const tx = await getContract(signer).addRecord(recordForm.hash, recordForm.uri, recordForm.type);
      notify("Record registration submitted. Waiting for confirmation…");
      await tx.wait();
      setRecordForm({ type: "Clinical Summary", hash: "", uri: "" });
      await refresh();
      notify("Healthcare record commitment registered on-chain.");
    } catch (e) { notify(e.shortMessage || e.reason || e.message || "Record registration failed."); }
    finally { setBusy(false); }
  }

  async function registerProvider(e) {
    e.preventDefault();
    if (!(await ensureWallet())) return;
    setBusy(true);
    try {
      const { signer } = await connectWallet();
      const tx = await getContract(signer).registerProvider(providerForm.organizationHash || `org:${Date.now()}`);
      await tx.wait();
      setProviderForm({ organizationHash: "" });
      notify("Provider registration recorded. The contract owner can now verify it.");
    } catch (e) { notify(e.shortMessage || e.reason || e.message || "Provider registration failed."); }
    finally { setBusy(false); }
  }

  async function verifyProvider(e) {
    e.preventDefault();
    if (!(await ensureWallet())) return;
    if (!/^0x[a-fA-F0-9]{40}$/.test(verifyAddress)) { notify("Enter a full provider wallet address."); return; }
    setBusy(true);
    try {
      const { signer } = await connectWallet();
      const c = getContract(signer);
      const owner = await c.owner();
      if (owner.toLowerCase() !== account.toLowerCase()) { notify("Only the contract owner can verify providers."); return; }
      const tx = await c.setProviderVerification(verifyAddress, true);
      await tx.wait();
      setVerifyAddress("");
      notify("Provider verification committed on-chain.");
    } catch (e) { notify(e.shortMessage || e.reason || e.message || "Provider verification failed."); }
    finally { setBusy(false); }
  }

  async function grantConsent(e) {
    e.preventDefault();
    if (!(await ensureWallet())) return;
    if (!/^0x[a-fA-F0-9]{40}$/.test(consentForm.provider)) { notify("Enter the provider's full 42-character wallet address."); return; }
    if (!consentForm.recordId) { notify("Select a record first."); return; }
    setBusy(true);
    try {
      const { signer } = await connectWallet();
      const expiresAt = Math.floor(Date.now() / 1000) + Number(consentForm.expiry) * 86400;
      const tx = await getContract(signer).grantConsent(consentForm.provider, Number(consentForm.recordId), consentForm.purpose, expiresAt, consentForm.view, consentForm.share);
      notify("Consent transaction submitted. Waiting for confirmation…");
      await tx.wait();
      notify("Consent policy committed on-chain.");
    } catch (e) { notify(e.shortMessage || e.reason || e.message || "Consent creation failed."); }
    finally { setBusy(false); }
  }

  async function emergencyAccess(e) {
    e.preventDefault();
    if (!(await ensureWallet())) return;
    setBusy(true);
    try {
      const { signer } = await connectWallet();
      const tx = await getContract(signer).emergencyAccess(Number(emergencyForm.recordId), emergencyForm.reason);
      await tx.wait();
      notify("Emergency access event recorded in the immutable audit trail.");
      setAuditLoaded(false);
    } catch (e) { notify(e.shortMessage || e.reason || e.message || "Emergency access failed."); }
    finally { setBusy(false); }
  }

  async function loadAudit() {
    if (!CONTRACT_ADDRESS || !account || chainId !== EXPECTED_CHAIN_ID) {
      setLogs([
        { actor: "0x91D4…AA28", action: "VIEW_RECORD", recordId: 102, time: "2m ago", tone: "normal" },
        { actor: "0x32F1…C81B", action: "CONSENT_GRANTED", recordId: 101, time: "1h ago", tone: "consent" },
        { actor: "0xE4B9…712A", action: "EMERGENCY_BREAK_GLASS", recordId: 103, time: "3h ago", tone: "alert" }
      ]);
      setAuditLoaded(true); return;
    }
    try {
      const provider = getBrowserProvider();
      const c = getContract(provider);
      const count = Number(await c.accessLogCount());
      const page = await c.getAccessLogs(Math.max(0, count - 25), 25);
      setLogs(page.slice().reverse().map(x => ({ actor: short(x.actor), action: x.action, recordId: Number(x.recordId), time: timeAgo(x.timestamp), tone: x.action.includes("EMERGENCY") ? "alert" : x.action.includes("CONSENT") ? "consent" : "normal" })));
      setAuditLoaded(true);
    } catch (e) { notify(e.shortMessage || e.message || "Could not load audit events."); }
  }

  const stats = useMemo(() => ({
    records: records.length,
    active: records.filter(r => r.status === "ACTIVE").length,
    providers: providers.filter(p => p.verified).length,
    audit: logs.length || 7
  }), [records, providers, logs]);

  const filtered = records.filter(r => `${r.type} ${r.hash} ${r.id}`.toLowerCase().includes(search.toLowerCase()));

  const nav = [
    ["dashboard", "Command Center", LayoutDashboard],
    ["records", "Health Records", FileCheck2],
    ["consent", "Consent Vault", KeyRound],
    ["providers", "Provider Network", Users],
    ["audit", "Audit Trail", ClipboardCheck],
    ["emergency", "Emergency Access", Siren]
  ];

  const go = (id) => { setSection(id); setMenu(false); };

  return <div className="app">
    <div className="wood-grain" />
    {busy && <div className="loading-line" />}
    <header className="nav">
      <button className="brand" onClick={() => go("dashboard")}>
        <span className="brand-mark"><HeartPulse size={20}/></span>
        <span><strong>HEALTHLEDGER</strong><small>DECENTRALIZED CARE EXCHANGE</small></span>
      </button>
      <button className="mobile-menu" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <nav className={`nav-links ${menu ? "open" : ""}`}>
        {nav.map(([id, label, Icon]) => <button key={id} className={section === id ? "active" : ""} onClick={() => go(id)}><Icon size={15}/>{label}</button>)}
      </nav>
      <div className="nav-right">
        <button className={`network ${chainId === EXPECTED_CHAIN_ID ? "good" : "warning-network"}`} onClick={chainId === EXPECTED_CHAIN_ID ? undefined : switchNetwork} title={chainId === EXPECTED_CHAIN_ID ? "Local Hardhat · chain 31337" : "Click to switch MetaMask to Local Hardhat · chain 31337"}>
          <span className="pulse"/>{chainId === EXPECTED_CHAIN_ID ? "Hardhat 31337" : "Switch to 31337"}
        </button>
        <button className="wallet" onClick={account ? changeAccount : connect} title={account ? "Open MetaMask so you can select a different active account" : "Connect MetaMask"}>
          <Wallet size={15}/><span>{account ? short(account) : "Connect wallet"}</span>{account && <small className="wallet-change">Change</small>}
        </button>
      </div>
    </header>

    <main>
      {section === "dashboard" && <>
        <section className="hero section-pad">
          <div className="hero-copy">
            <div className="eyebrow"><span/> PRIVACY-FIRST HEALTH INFRASTRUCTURE</div>
            <h1>Healthcare data,<br/><em>owned</em><br/><span>by people.</span></h1>
            <p>A cinematic Web3 exchange for consent-driven access, verifiable record integrity, provider permissions and an immutable clinical audit trail — without placing raw health data on-chain.</p>
            <div className="hero-actions">
              <button className="primary" onClick={() => go("records")}>Open health vault <ArrowRight size={17}/></button>
              <button className="secondary" onClick={() => go("consent")}>Manage consent <KeyRound size={16}/></button>
            </div>
            <div className="trust-row"><span><Check/> Patient-controlled consent</span><span><Check/> Hashes, not PHI</span><span><Check/> Auditable access</span></div>
          </div>
          <div className="hero-core">
            <div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="orbit orbit-c"/>
            <div className="core-card"><Fingerprint size={44}/><small>HEALTHLEDGER</small><strong>VERIFIED</strong><span>CONSENT LAYER ACTIVE</span></div>
            <div className="float-card one"><FileLock2 size={15}/><b>Encrypted payloads</b><small>Clinical data stays off-chain</small></div>
            <div className="float-card two"><ShieldCheck size={15}/><b>Consent enforced</b><small>Time-bound permissions</small></div>
            <div className="float-card three"><Network size={15}/><b>Immutable audit</b><small>Every access leaves evidence</small></div>
          </div>
        </section>

        <section className="stats section-pad">
          <Stat icon={Database} label="REGISTERED RECORDS" value={stats.records} suffix=" commitments" note="patient vault" />
          <Stat icon={ShieldCheck} label="ACTIVE RECORDS" value={stats.active} suffix=" protected" note="consent-ready" />
          <Stat icon={Stethoscope} label="VERIFIED PROVIDERS" value={stats.providers} suffix=" network" note="trusted entities" />
          <Stat icon={ClipboardCheck} label="AUDIT EVENTS" value={stats.audit} suffix=" logged" note="on-chain trail" />
        </section>

        <section className="protocol section-pad">
          <div className="split-title"><div><div className="eyebrow"><span/> THE PROTOCOL</div><h2>Trust is not a promise.<br/><i>It is a state transition.</i></h2></div><p>Designed like a modern health-data control plane, secured like a smart contract. Every meaningful permission change becomes an auditable blockchain state.</p></div>
          <div className="feature-grid">
            <Feature icon={LockKeyhole} title="Patient-controlled access" text="The patient wallet is the policy authority for their record commitments and consent lifecycle." />
            <Feature icon={FileLock2} title="Data minimization" text="Only hashes, encrypted references, timestamps and permissions are persisted on-chain." />
            <Feature icon={ClipboardCheck} title="Evidence by default" text="Access events become a durable trail that can be independently verified later." />
          </div>
        </section>

        <section className="lifecycle section-pad">
          <div className="eyebrow"><span/> DATA LIFECYCLE</div><h2>From record to permission.</h2>
          <div className="steps">
            <Step n="01" title="Commit" text="Hash the clinical payload and register an encrypted off-chain reference." />
            <Step n="02" title="Authorize" text="Verify a provider and create a time-bound, purpose-specific consent." />
            <Step n="03" title="Access" text="A provider reads only through an active consent and emits an audit event." />
            <Step n="04" title="Revoke" text="The patient can terminate access, while the historical evidence remains." />
          </div>
        </section>
      </>}

      {section === "records" && <Page title="Your health vault." eyebrow="01 · RECORDS" description="A patient-centric registry of cryptographic commitments. The blockchain never stores raw clinical payloads." icon={Database}>
        <div className="workspace-head"><div><h2>Record commitments</h2><p>Connected wallet: {short(account)}</p></div><div className="head-actions"><button className="ghost" onClick={refresh}><RefreshCw size={13}/> Sync</button><button className="primary small" onClick={() => go("records-new")}><Plus size={14}/> Add record</button></div></div>
        {section === "records-new" ? null : <><div className="search"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by record type, hash or ID" /></div><div className="record-list">{filtered.map(r => <RecordRow key={r.id} record={r} onView={() => notify("Viewer would decrypt the off-chain payload after policy validation.")} />)}</div></>}
        <div className="privacy-note"><FileLock2 size={18}/><div><b>Privacy boundary</b><p>Store encrypted FHIR/JSON/PDF payloads off-chain. Put only a hash and encrypted URI on the blockchain so the ledger can prove integrity without exposing PHI.</p></div></div>
      </Page>}

      {section === "records-new" && <Page title="Register a record." eyebrow="01 · RECORDS / NEW" description="Create an on-chain commitment for an encrypted health payload." icon={Plus}><form className="form-card" onSubmit={addRecord}><Field label="Record type"><select value={recordForm.type} onChange={e => setRecordForm({...recordForm,type:e.target.value})}><option>Clinical Summary</option><option>Lab Results</option><option>Imaging Report</option><option>Prescription</option><option>Discharge Summary</option></select></Field><Field label="Cryptographic hash"><input value={recordForm.hash} onChange={e => setRecordForm({...recordForm,hash:e.target.value})} placeholder="sha256:..." /></Field><Field label="Encrypted URI / CID"><input value={recordForm.uri} onChange={e => setRecordForm({...recordForm,uri:e.target.value})} placeholder="ipfs://encrypted/..." /></Field><button className="primary full" disabled={busy}><Zap size={15}/> Register commitment on-chain</button><div className="form-proof"><Check/> No clinical payload is sent to the smart contract.</div></form></Page>}

      {section === "consent" && <Page title="Consent vault." eyebrow="02 · CONSENT" description="Turn healthcare access into an explicit, inspectable permission: who, what, why, and until when." icon={KeyRound}><div className="consent-layout"><form className="form-card" onSubmit={grantConsent}><Field label="Provider wallet"><input value={consentForm.provider} onChange={e => setConsentForm({...consentForm,provider:e.target.value})} placeholder="0x full verified provider address" /></Field><Field label="Record"><select value={consentForm.recordId} onChange={e => setConsentForm({...consentForm,recordId:e.target.value})}><option value="">Select record</option>{records.map(r=><option key={r.id} value={r.id}>#{r.id} · {r.type}</option>)}</select></Field><Field label="Purpose"><input value={consentForm.purpose} onChange={e => setConsentForm({...consentForm,purpose:e.target.value})}/></Field><Field label="Duration"><select value={consentForm.expiry} onChange={e => setConsentForm({...consentForm,expiry:e.target.value})}><option value="1">24 hours</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select></Field><div className="permissions"><label><input type="checkbox" checked={consentForm.view} onChange={e=>setConsentForm({...consentForm,view:e.target.checked})}/><span>View record</span></label><label><input type="checkbox" checked={consentForm.share} onChange={e=>setConsentForm({...consentForm,share:e.target.checked})}/><span>Share onward</span></label></div><button className="primary full" disabled={busy}><KeyRound size={15}/> Create consent</button></form><div className="consent-card"><div className="seal"><KeyRound size={28}/></div><span>CONSENT CONTRACT</span><strong>Access is a<br/>permission, not<br/><em>an assumption.</em></strong><p>Each consent can be bounded by provider, record, purpose, expiry and permissions. Revocation changes the on-chain state immediately.</p><div className="proof-line"><Check size={14}/> Patient wallet as policy authority</div><div className="proof-line"><Check size={14}/> Expiry enforced by contract</div><div className="proof-line"><Check size={14}/> Revoke without deleting history</div></div></div></Page>}

      {section === "providers" && <Page title="Provider network." eyebrow="03 · PROVIDERS" description="A visible trust layer for organizations requesting access to patient-controlled data." icon={Users}><div className="workspace-head"><div><h2>Verified entities</h2><p>Provider identity should be backed by verifiable credentials in production.</p></div></div><div className="provider-grid">{DEMO_PROVIDERS.map((p,i)=><div className="provider" key={p.address}><div className="provider-icon"><Stethoscope size={20}/></div><div className="provider-main"><span className={p.verified?"verified":"pending"}>{p.verified?<BadgeCheck size={13}/>:<Clock3 size={13}/>} {p.verified?"VERIFIED":"PENDING"}</span><h3>{p.name}</h3><p>{p.specialty}</p><code>{p.address}</code></div><ChevronRight size={16}/></div>)}</div><form className="inline-form" onSubmit={registerProvider}><div><b>Register this wallet as a provider</b><span>Use an organization identifier hash — not a sensitive business document.</span></div><input value={providerForm.organizationHash} onChange={e=>setProviderForm({organizationHash:e.target.value})} placeholder="organization hash"/><button className="secondary" disabled={busy}><Send size={14}/> Register</button></form><form className="inline-form admin-form" onSubmit={verifyProvider}><div><b>Owner verification</b><span>Connected owner wallet can verify a registered provider.</span></div><input value={verifyAddress} onChange={e=>setVerifyAddress(e.target.value)} placeholder="provider 0x address"/><button className="primary" disabled={busy}><BadgeCheck size={14}/> Verify</button></form></Page>}

      {section === "audit" && <Page title="The audit trail." eyebrow="04 · AUDIT" description="A human-readable view over access events emitted by the smart contract." icon={ClipboardCheck}><div className="audit-head"><div className="audit-seal"><ClipboardCheck size={22}/></div><div><h2>Immutable access evidence</h2><p>Events remain visible even after consent is revoked.</p></div><button className="ghost" onClick={loadAudit}><RefreshCw size={13}/> {auditLoaded?"Refresh":"Load events"}</button></div><div className="timeline">{(logs.length?logs:[{actor:"—",action:"NO EVENTS LOADED",recordId:"—",time:"—",tone:"normal"}]).map((l,i)=><div className={`timeline-row ${l.tone}`} key={i}><div className="dot"/><div className="timeline-main"><b>{l.action}</b><span>Actor {l.actor} · Record #{l.recordId}</span></div><time>{l.time}</time></div>)}</div></Page>}

      {section === "emergency" && <Page title="Emergency access." eyebrow="05 · BREAK-GLASS" description="A deliberately visible exception path for critical care scenarios. Every invocation becomes a permanent audit event." icon={Siren}><div className="emergency-layout"><form className="form-card emergency" onSubmit={emergencyAccess}><div className="warning"><Siren size={18}/><div><b>Break-glass access</b><span>Use only when normal consent cannot be obtained in time.</span></div></div><Field label="Record"><select value={emergencyForm.recordId} onChange={e=>setEmergencyForm({...emergencyForm,recordId:e.target.value})}><option value="">Select active record</option>{records.filter(r=>r.status==="ACTIVE").map(r=><option key={r.id} value={r.id}>#{r.id} · {r.type}</option>)}</select></Field><Field label="Reason"><textarea value={emergencyForm.reason} onChange={e=>setEmergencyForm({...emergencyForm,reason:e.target.value})}/></Field><button className="danger full" disabled={busy}><Siren size={15}/> Record emergency access</button><p className="danger-note">This demo records the event; production systems should add institutional policy checks, incident review and time-limited decryption keys.</p></form><div className="emergency-art"><div className="radar"><div/><div/><div/></div><div className="emergency-copy"><span>BREAK-GLASS PROTOCOL</span><strong>When care cannot wait,<br/><em>evidence still matters.</em></strong><p>Emergency access is intentionally noisy: the actor, patient, record and reason become part of the audit trail.</p></div></div></div></Page>}
    </main>

    <footer className="footer section-pad"><div><div className="brand static"><span className="brand-mark"><HeartPulse size={18}/></span><span><strong>HEALTHLEDGER</strong><small>WEB3 HEALTH DATA CONTROL PLANE</small></span></div><p>Recruiter-ready prototype for consent-driven healthcare data exchange. Built for demonstration, architecture discussion and smart-contract engineering practice.</p></div><div className="footer-meta"><span><Network size={13}/> CHAIN {EXPECTED_CHAIN_ID}</span><span><LockKeyhole size={13}/> PHI OFF-CHAIN</span><span><BadgeCheck size={13}/> AUDITABLE</span></div></footer>
    {toast && <div className="toast"><Check size={15}/>{toast}</div>}
  </div>;
}

function Stat({icon:Icon,label,value,suffix,note}) { return <div className="stat"><div className="stat-icon"><Icon size={18}/></div><div><small>{label}</small><b>{value}<span>{suffix}</span></b><em>{note}</em></div></div>; }
function Feature({icon:Icon,title,text}) { return <div className="feature"><div className="feature-icon"><Icon size={20}/></div><div><h3>{title}</h3><p>{text}</p></div><ArrowRight size={15}/></div>; }
function Step({n,title,text}) { return <div className="step"><small>{n}</small><span></span><h3>{title}</h3><p>{text}</p></div>; }
function Page({title,eyebrow,description,icon:Icon,children}) { return <><section className="page-hero section-pad"><div className="eyebrow"><span/> {eyebrow}</div><div className="page-title-row"><div><h1>{title}</h1><p>{description}</p></div><div className="page-icon"><Icon size={28}/></div></div></section><section className="page-content section-pad"><div className="workspace">{children}</div></section></>; }
function Field({label,children}) { return <label className="field"><span>{label}</span>{children}</label>; }
function RecordRow({record,onView}) { return <div className="record-row"><div className="record-art"><FileCheck2 size={22}/><small>#{record.id}</small></div><div className="record-main"><span>{record.type}</span><h3>Encrypted health record commitment</h3><p>{record.hash}</p></div><div className="record-meta"><span>{record.created}</span><b className={record.status === "ACTIVE"?"active":"inactive"}>{record.status}</b></div><button className="row-button" onClick={onView}>Inspect <ArrowRight size={13}/></button></div>; }

export default App;
