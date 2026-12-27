import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { isIOS } from './Services/mobilePlatform';
import './ios.css';
import './styles.css';
import './design-system.css';
if (isIOS()) document.documentElement.classList.add('planwise-ios');

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
      <App />
  </React.StrictMode>
);
