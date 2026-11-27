import Home from './pages/Home.jsx';

// Main application layout. Other pages can be added here.
export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Ledger Wallet</h1>
      </header>
      <main>
        <Home />
      </main>
    </div>
  );
}