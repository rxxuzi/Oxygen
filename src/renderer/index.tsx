import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/globals.css';

// The full window.electron type lives in window.d.ts (single source of truth).

// Create root element
const container = document.getElementById('root');
if (!container) throw new Error('Failed to find the root element');

const root = ReactDOM.createRoot(container);

// Render app
root.render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);