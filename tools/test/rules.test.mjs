/** Who can read and write what, checked against the emulators. Run with `npm run test:rules`. */
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { deleteObject, getBytes, getMetadata, listAll, ref, updateMetadata, uploadBytes } from 'firebase/storage';

const rules = f => readFileSync(new URL(`../../firebase/${f}`, import.meta.url), 'utf8');
const BUCKET = 'gs://demo-fewerlabs-blog.appspot.com';
const post = { title: 'Test', description: 'Test.', date: '2027-01-05', updated: '', product: '', image: '', imageAlt: '', phrase: '', cover: '', generator: '', body: 'Test' };
const draft = (more = {}) => ({ ...post, savedAt: serverTimestamp(), ...more });
const live = (more = {}) => ({ ...post, version: 'v1', publishedAt: serverTimestamp(), ...more });
const png = new Uint8Array([137, 80, 78, 71]);
const file = { contentType: 'image/png' };

let env, admin, outsiders;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-fewerlabs-blog', firestore: { rules: rules('firestore.rules') }, storage: { rules: rules('storage.rules') } });
  admin = env.authenticatedContext('owner', { email: 'Owner@example.com', email_verified: true });
  outsiders = {
    'signed out': env.unauthenticatedContext(),
    'another Google account': env.authenticatedContext('other', { email: 'other@example.com', email_verified: true }),
    'the owner\u2019s email, not verified': env.authenticatedContext('fake', { email: 'owner@example.com', email_verified: false }),
    'an anonymous player': env.authenticatedContext('player'),
  };
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore(), files = c.storage(BUCKET);
    await setDoc(doc(db, 'admins/owner@example.com'), {});
    await setDoc(doc(db, 'posts/a-draft'), post);
    await setDoc(doc(db, 'published/a-post'), post);
    await setDoc(doc(db, 'settings/publish'), { hook: 'secret' });
    await uploadBytes(ref(files, 'blog/img/draft.png'), png, file);
    await uploadBytes(ref(files, 'blog/img/live.png'), png, { ...file, customMetadata: { published: 'true' } });
  });
});
after(() => env.cleanup());

const db = c => c.firestore();
const pic = (c, name) => ref(c.storage(BUCKET), `blog/img/${name}`);

for (const who of ['signed out', 'another Google account', 'the owner\u2019s email, not verified', 'an anonymous player']) {
  test(`${who}: reads what is published and nothing else`, async () => {
    const c = outsiders[who];
    await assertSucceeds(getDoc(doc(db(c), 'published/a-post')));
    await assertSucceeds(getBytes(pic(c, 'live.png')));
    await assertFails(getDoc(doc(db(c), 'posts/a-draft')));
    await assertFails(getDocs(collection(db(c), 'posts')));
    await assertFails(getDoc(doc(db(c), 'settings/publish')));
    await assertFails(getDocs(collection(db(c), 'admins')));
    await assertFails(getBytes(pic(c, 'draft.png')));
    await assertFails(getMetadata(pic(c, 'draft.png')));
    await assertFails(listAll(ref(c.storage(BUCKET), 'blog/img')));
  });
  test(`${who}: writes nothing`, async () => {
    const c = outsiders[who];
    await assertFails(setDoc(doc(db(c), 'posts/new'), draft()));
    await assertFails(setDoc(doc(db(c), 'posts/a-draft'), draft()));
    await assertFails(deleteDoc(doc(db(c), 'posts/a-draft')));
    await assertFails(setDoc(doc(db(c), 'published/new'), live()));
    await assertFails(setDoc(doc(db(c), 'published/a-post'), live()));
    await assertFails(deleteDoc(doc(db(c), 'published/a-post')));
    await assertFails(setDoc(doc(db(c), 'redirects/a-post'), { to: 'elsewhere' }));
    await assertFails(setDoc(doc(db(c), 'settings/publish'), { hook: 'x' }));
    await assertFails(setDoc(doc(db(c), 'admins/other@example.com'), {}));
    await assertFails(uploadBytes(pic(c, 'new.png'), png, file));
    await assertFails(updateMetadata(pic(c, 'draft.png'), { customMetadata: { published: 'true' } }));
    await assertFails(deleteObject(pic(c, 'live.png')));
  });
}

test('an admin can write, publish, unpublish and delete', async () => {
  await assertSucceeds(getDocs(collection(db(admin), 'posts')));
  await assertSucceeds(setDoc(doc(db(admin), 'posts/new'), draft({ title: '' })));
  const batch = writeBatch(db(admin));
  batch.set(doc(db(admin), 'posts/new'), draft());
  batch.set(doc(db(admin), 'published/new'), live());
  await assertSucceeds(batch.commit());
  await assertSucceeds(deleteDoc(doc(db(admin), 'published/new')));
  await assertSucceeds(deleteDoc(doc(db(admin), 'posts/new')));
  await assertSucceeds(setDoc(doc(db(admin), 'redirects/new'), { to: 'newer' }));
  await assertSucceeds(setDoc(doc(db(admin), 'settings/publish'), { hook: 'x' }));
  await assertSucceeds(uploadBytes(pic(admin, 'new.png'), png, file));
  await assertSucceeds(updateMetadata(pic(admin, 'draft.png'), { customMetadata: { published: 'true' } }));
  await assertSucceeds(deleteObject(pic(admin, 'new.png')));
});

test('an admin cannot store something broken', async () => {
  await assertFails(setDoc(doc(db(admin), 'posts/Bad Slug'), draft()));
  await assertFails(setDoc(doc(db(admin), 'posts/index'), draft()));
  await assertFails(setDoc(doc(db(admin), 'posts/new'), draft({ extra: 1 })));
  await assertFails(setDoc(doc(db(admin), 'published/new'), live({ title: '' })));
  await assertFails(setDoc(doc(db(admin), 'published/new'), live({ date: 'soon' })));
  await assertFails(setDoc(doc(db(admin), 'redirects/new'), { to: 'https://elsewhere.example' }));
  await assertFails(setDoc(doc(db(admin), 'admins/other@example.com'), {}));
  await assertFails(uploadBytes(pic(admin, 'page.html'), png, { contentType: 'text/html' }));
  await assertFails(uploadBytes(pic(admin, 'fake.png'), png, { contentType: 'text/html' }));
});
