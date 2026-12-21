import { hydrate, render } from 'preact';
import { App } from './App.jsx';
import './styles.css';

const root = document.getElementById('root');
const mount = root.hasChildNodes() ? hydrate : render;
mount(<App />, root);
