/** Which Firebase project the blog uses: firebase/web-config.json, or the emulators with CMS_EMULATORS=1. */
import { readFileSync } from 'node:fs';

const real = JSON.parse(readFileSync(new URL('../firebase/web-config.json', import.meta.url), 'utf8'));
// A project id that starts with "demo-" can never reach a real project.
const local = {
  apiKey: 'demo', authDomain: 'demo-fewerlabs-blog.firebaseapp.com', projectId: 'demo-fewerlabs-blog', storageBucket: 'demo-fewerlabs-blog.appspot.com', appId: 'demo',
  emulators: { auth: 'http://127.0.0.1:9199', firestore: 'http://127.0.0.1:8180', storage: 'http://127.0.0.1:9299' },
};

/** null until the project is filled in; the blog is then built from blog/posts/ alone. */
export const cms = process.env.CMS_EMULATORS ? local : real.projectId ? real : null;
