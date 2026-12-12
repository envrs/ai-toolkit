import Link from 'next/link';
import { loadPolicy, loadPrices } from '@/lib/config';
import { supportedProviders } from '@/lib/providers';
import { CopyButton } from './copy-button';

const agentPrompt = `Add an AI Gateway request to this project. Read the AI Gateway quickstart, configure the gateway base URL and team API key through environment variables, then send a text-generation request through the gateway. Keep credentials server-side and run the request locally.`;
const keyCommand = 'pnpm --filter gateway keys:create --tenant team';

const modalities = [
  {
    title: 'Text generation',
    description: 'Generate and stream text through your preferred model.',
    code: 'POST /v1/chat',
    sample: `curl -N http://localhost:3000/v1/chat \\\n  -H "Authorization: Bearer $AI_GATEWAY_API_KEY" \\\n  -H 'Content-Type: application/json' \\\n  -d '{"model":"openai/gpt-4o-mini","messages":[]}'`,
  },
  {
    title: 'Image generation',
    description: 'Create images from a prompt using a compatible provider.',
    code: 'Image models',
    sample:
      'Browse the model catalog and choose a model with image generation support.',
  },
  {
    title: 'Video generation',
    description: 'Generate and save video with a supported model.',
    code: 'Video models',
    sample:
      'Browse the model catalog and choose a model with video generation support.',
  },
  {
    title: 'Realtime',
    description: 'Build a live speech session for interactive experiences.',
    code: 'Realtime models',
    sample:
      'Choose a realtime-capable model from the AI Gateway model catalog.',
  },
  {
    title: 'Speech',
    description: 'Generate speech or transcribe audio with model routing.',
    code: 'Speech models',
    sample:
      'Choose a speech or transcription model from the AI Gateway model catalog.',
  },
  {
    title: 'Decision',
    description: 'Answer typed questions about application state.',
    code: 'Structured output',
    sample:
      'Use a structured-output capable model and validate the response against your application schema.',
  },
];

export default function HomePage() {
  const policy = loadPolicy();
  const prices = loadPrices();
  const providers = supportedProviders();

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link href="/" className="brand" aria-label="AI Gateway home">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>AI Gateway</span>
        </Link>
        <nav className="topnav" aria-label="Main navigation">
          <Link href="/models">Models</Link>
          <Link href="/keys">API keys</Link>
          <Link href="/team">Teams</Link>
          <a href="#quickstarts">Quickstarts</a>
          <a href="#routing">Routing</a>
        </nav>
        <div className="workspace-chip">
          <span className="status-dot" /> Team workspace
        </div>
      </header>

      <main className="dashboard">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Workspace overview</p>
            <h1>Build with AI Gateway</h1>
            <p className="page-lede">
              One team API key for your coding agents, personal agents, and
              applications. Route across providers and keep spend visible.
            </p>
          </div>
          <Link className="button button-primary" href="/keys">
            Manage API keys <span aria-hidden="true">↗</span>
          </Link>
        </div>

        <section
          className="setup-layout"
          aria-label="Get started with AI Gateway"
        >
          <div className="setup-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Getting started</p>
                <h2>Make your first request</h2>
              </div>
              <span className="step-count">3 steps</span>
            </div>

            <div className="setup-step" id="create-key">
              <div className="step-marker">1</div>
              <div className="step-body">
                <div className="step-title-row">
                  <h3>Create an API key</h3>
                  <span className="step-state">Start here</span>
                </div>
                <p>
                  Create a scoped key with an optional spend limit and expiry.
                  The secret is shown once and can be revoked at any time.
                </p>
                <Link
                  className="button button-secondary key-manager-link"
                  href="/keys"
                >
                  Open API key manager <span aria-hidden="true">→</span>
                </Link>
                <div className="command-row">
                  <code>{keyCommand}</code>
                  <CopyButton value={keyCommand} label="Copy command" />
                </div>
              </div>
            </div>

            <div className="setup-step">
              <div className="step-marker">2</div>
              <div className="step-body">
                <div className="step-title-row">
                  <h3>Connect a coding agent</h3>
                </div>
                <p>
                  Ask your agent to send model requests through AI Gateway, or
                  configure a supported agent to route its own requests through
                  it.
                </p>
                <div className="prompt-box">
                  <p>{agentPrompt}</p>
                  <CopyButton value={agentPrompt} label="Copy prompt" />
                </div>
                <a className="text-link" href="#quickstarts">
                  View coding agent setup <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>

            <div className="setup-step setup-step-last">
              <div className="step-marker">3</div>
              <div className="step-body">
                <div className="step-title-row">
                  <h3>Choose a modality quickstart</h3>
                </div>
                <p>
                  Start with text, image, video, realtime, speech, or typed
                  decisions.
                </p>
                <a className="text-link" href="#quickstarts">
                  Browse quickstarts <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>
          </div>

          <aside className="overview-panel" aria-label="Gateway overview">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Gateway overview</p>
                <h2>One key. Every model.</h2>
              </div>
              <span className="live-indicator">
                <span className="status-dot" /> Ready
              </span>
            </div>
            <p className="overview-copy">
              Use a single credential for requests across your configured
              providers. Routing rules and provider credentials stay on your
              server.
            </p>
            <div className="metric-list">
              <div className="metric-row">
                <span>Configured routes</span>
                <strong>{policy.routes.length}</strong>
              </div>
              <div className="metric-row">
                <span>Available providers</span>
                <strong>{providers.length}</strong>
              </div>
              <div className="metric-row">
                <span>Pricing currency</span>
                <strong>{prices.currency}</strong>
              </div>
            </div>
            <div className="overview-links">
              <Link href="/models">
                Browse AI Gateway models <span aria-hidden="true">→</span>
              </Link>
              <a href="#spend">
                Set up spend tracking <span aria-hidden="true">→</span>
              </a>
            </div>
          </aside>
        </section>

        <section className="section-block" id="quickstarts">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Start building</p>
              <h2>Modality quickstarts</h2>
              <p>Choose the kind of request your product needs.</p>
            </div>
            <Link className="text-link" href="/models">
              Explore models <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="modality-grid">
            {modalities.map((modality, index) => (
              <details className="modality-card" key={modality.title}>
                <summary>
                  <span className="modality-icon" aria-hidden="true">
                    {['T', 'I', 'V', 'R', 'S', 'D'][index]}
                  </span>
                  <span className="modality-copy">
                    <strong>{modality.title}</strong>
                    <span>{modality.description}</span>
                  </span>
                  <span className="expand-mark" aria-hidden="true">
                    +
                  </span>
                </summary>
                <div className="modality-detail">
                  <span className="endpoint-label">{modality.code}</span>
                  <pre>{modality.sample}</pre>
                  <Link href="/models" className="text-link">
                    Find a compatible model <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </details>
            ))}
          </div>
        </section>

        <section className="insights-layout" id="routing">
          <div className="insight-card catalog-card">
            <p className="eyebrow">Models &amp; leaderboards</p>
            <h2>Compare models before you route.</h2>
            <p>
              Explore provider availability, capabilities, and configured
              pricing. Pair recorded usage with the authenticated API for token,
              request, and cost trends.
            </p>
            <Link className="button button-secondary" href="/models">
              Browse models <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="insight-card routing-card">
            <p className="eyebrow">Team routing</p>
            <h2>Set the rules once.</h2>
            <p>
              Rewrite a requested model to another route or deny a model for
              requests using this gateway&apos;s team credentials.
            </p>
            <div className="routing-preview">
              <code>requested model</code>
              <span aria-hidden="true">→</span>
              <code>team policy</code>
              <span aria-hidden="true">→</span>
              <code>provider route</code>
            </div>
          </div>
          <div className="insight-card spend-card" id="spend">
            <p className="eyebrow">Spend tracking</p>
            <h2>Follow every request.</h2>
            <p>
              Read usage totals for a key. Completed requests record token
              counts and cost against your configured model prices.
            </p>
            <div className="routing-preview">
              <code>GET /v1/usage</code>
              <span aria-hidden="true">·</span>
              <code>Bearer team key required</code>
            </div>
          </div>
        </section>

        <footer className="dashboard-footer">
          <span>
            AI Gateway <span className="footer-separator">/</span> Team control
            plane
          </span>
          <Link href="https://github.com/khulnasoft/ai-toolkit">
            Documentation and source <span aria-hidden="true">↗</span>
          </Link>
        </footer>
      </main>
    </div>
  );
}
