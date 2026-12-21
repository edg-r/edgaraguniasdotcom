import { hydrate, render } from 'preact';
import { App } from './App.jsx';
import './styles.css';

const root = document.getElementById('root');
// The prototype's extra tiles are not in the prerendered page.
if (new URLSearchParams(location.search).has('tiles')) root.textContent = '';
const mount = root.hasChildNodes() ? hydrate : render;
mount(<App />, root);
