import { Component } from 'react';
import { reportError } from './lib.js';

/** Last safety net: if a screen crashes, show a way back instead of a blank page. */
export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    console.error('Balisou a rencontré une erreur :', error, info?.componentStack);
    reportError('écran', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="gate" role="alert">
        <div className="card center">
          <div className="brand big">OUPS</div>
          <p className="lead">Un petit bug a interrompu l'app. Tes missions sont en sécurité sur le serveur.</p>
          <div className="row"><button className="btn" onClick={() => location.reload()}>Recharger l'app</button></div>
          <p className="muted small-detail">Détail : {String(this.state.error?.message || this.state.error).slice(0, 200)}</p>
        </div>
      </main>
    );
  }
}

/** A safety net for one part of the app (a chat, a panel): a crash there is reported and closes only that part. */
export class Safe extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    console.error(`Balisou (${this.props.name || 'écran'}) :`, error, info?.componentStack);
    reportError(this.props.name || 'écran', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    const retry = () => this.setState({ error: null });
    return (
      <div className="safe-fail" role="alert">
        <p><b>Oups, ce panneau a eu un souci.</b><br />Le reste de Balisou fonctionne normalement.</p>
        <div className="row">
          <button className="btn ghost" onClick={() => { retry(); this.props.onClose?.(); }}>Fermer</button>
          <button className="btn" onClick={retry}>Réessayer</button>
        </div>
      </div>
    );
  }
}
