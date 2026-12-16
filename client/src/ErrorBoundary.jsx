import { Component } from 'react';
import { reportError } from './lib.js';

/** Last safety net: if a screen crashes, show a way back instead of a blank page. */
export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    console.error('Duo Missions a rencontré une erreur :', error, info?.componentStack);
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
