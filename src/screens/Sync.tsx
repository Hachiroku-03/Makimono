import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet, Pressable, ActivityIndicator, Share } from 'react-native';
import { P } from '../theme';
import { useApp } from '../store';
import * as db from '../db/repo';
import * as sync from '../sync/client';
import { success, error } from '../haptics';
import { setProxyOrigin } from '../sources/proxy';
import { Header, IconBtn, Row, Snack, useAccent, useBg, top } from '../Ui';

export default function SyncScreen({ back }: any) {
  const a = useAccent();
  const bg = useBg();
  const toast = useApp((s) => s.toast);
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [token, setToken] = useState('');
  const [last, setLast] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  useEffect(() => {
    db.readSettings().then((s) => {
      if (s.sync_url) setUrl(s.sync_url);
      setToken(s.sync_token ?? '');
      setLast(s.sync_last ?? '');
    });
  }, []);

  const stamp = async () => { const t = new Date().toLocaleString(); await db.writeSetting('sync_last', t); setLast(t); };

  const run = async (fn: () => Promise<any>, good: string) => {
    setBusy(true); setErr(''); setOk('');
    try { const r = await fn(); setOk(good); success(); return r; }
    catch (e: any) { setErr(e?.message ?? 'Request failed'); error(); return null; }
    finally { setBusy(false); }
  };

  // Persist the URL and flip the MangaDex proxy on — no login required for this.
  const saveUrl = async () => {
    const u = url.trim().replace(/\/$/, '');
    if (!u) return toast('Enter a server URL first');
    await db.writeSetting('sync_url', u);
    setProxyOrigin(u);
    setUrl(u);
    success();
    toast('Saved — MangaDex now routes through your backend');
  };

  const test = () => run(async () => {
    const u = url.trim().replace(/\/$/, '');
    if (!u) throw new Error('Enter a server URL first');
    const r = await sync.ping(u);
    await db.writeSetting('sync_url', u);
    setProxyOrigin(u);
    setUrl(u);
    return r;
  }, 'Server reachable · proxy active');

  const clearUrl = async () => {
    await db.writeSetting('sync_url', '');
    setProxyOrigin('');
    setUrl('');
    setOk(''); setErr('');
    toast('Proxy cleared — MangaDex will be hit directly');
  };

  const auth = (mode: 'register' | 'login') => run(async () => {
    if (!url.trim()) throw new Error('Enter the server URL first');
    if (!email.trim() || !pass) throw new Error('Email and password required');
    const u = url.trim().replace(/\/$/, '');
    const r = mode === 'register' ? await sync.register(u, email.trim(), pass) : await sync.login(u, email.trim(), pass);
    await sync.setCfg(u, r.token);
    setProxyOrigin(u);
    setToken(r.token);
    toast(mode === 'register' ? 'Account created' : 'Signed in');
    return r;
  }, mode === 'register' ? 'Account created' : 'Signed in');

  const doPush = () => run(async () => { await sync.push(); await stamp(); }, 'Library pushed to server');
  const doPull = () => run(async () => { await sync.pull(); await stamp(); }, 'Library pulled from server');
  const doExport = () => run(async () => { const data = await sync.exportBackup(); await Share.share({ message: JSON.stringify(data) }); return data; }, 'Backup shared');
  const doOverwrite = () => run(async () => { await sync.overwriteServer(); await stamp(); }, 'Server overwritten with this device');
  const signOut = async () => { await sync.setCfg(url, ''); setToken(''); setOk(''); setErr(''); toast('Signed out'); };

  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top() }}>
      <Header title="Sync & account" sub={token ? 'Signed in' : (url ? 'Proxy active · not signed in' : 'Not configured')}
        left={<IconBtn name="chevron-back" onPress={back} />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
        <View style={s.card}>
          <Text style={s.lab}>Server URL</Text>
          <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false}
            placeholder="http://192.168.1.50:8000" placeholderTextColor={P.faint} style={s.input} selectionColor={a} />
          <Text style={s.hint}>Physical device: your PC's LAN IP (ipconfig → IPv4). Emulator: http://10.0.2.2:8000. Backend must be running: python -m uvicorn main:app --host 0.0.0.0 --port 8000</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Pressable style={[s.btn, { backgroundColor: a, flex: 1 }]} onPress={test} disabled={busy}>
              <Text style={[s.btnT, { color: P.ink }]}>Test &amp; use</Text>
            </Pressable>
            <Pressable style={[s.btn, { borderColor: P.line, flex: 1 }]} onPress={saveUrl} disabled={busy}>
              <Text style={s.btnT}>Save URL</Text>
            </Pressable>
          </View>
          {!!url && (
            <Pressable style={[s.btn, { borderColor: P.magenta + '66', marginTop: 8 }]} onPress={clearUrl} disabled={busy}>
              <Text style={[s.btnT, { color: P.magenta }]}>Clear proxy</Text>
            </Pressable>
          )}

          {!token && (
            <>
              <Text style={s.lab}>Email</Text>
              <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
                placeholder="you@example.com" placeholderTextColor={P.faint} style={s.input} selectionColor={a} />
              <Text style={s.lab}>Password</Text>
              <TextInput value={pass} onChangeText={setPass} secureTextEntry
                placeholder="••••••••" placeholderTextColor={P.faint} style={s.input} selectionColor={a} />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <Pressable style={[s.btn, { backgroundColor: a, flex: 1 }]} onPress={() => auth('register')} disabled={busy}>
                  <Text style={[s.btnT, { color: P.ink }]}>Create account</Text>
                </Pressable>
                <Pressable style={[s.btn, { borderColor: P.line, flex: 1 }]} onPress={() => auth('login')} disabled={busy}>
                  <Text style={s.btnT}>Sign in</Text>
                </Pressable>
              </View>
            </>
          )}
          {token && (
            <>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <Pressable style={[s.btn, { backgroundColor: a, flex: 1 }]} onPress={doPush} disabled={busy}>
                  <Text style={[s.btnT, { color: P.ink }]}>Push now</Text>
                </Pressable>
                <Pressable style={[s.btn, { borderColor: P.line, flex: 1 }]} onPress={doPull} disabled={busy}>
                  <Text style={s.btnT}>Pull now</Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <Pressable style={[s.btn, { borderColor: P.line, flex: 1 }]} onPress={doExport} disabled={busy}>
                  <Text style={s.btnT}>Export backup</Text>
                </Pressable>
                <Pressable style={[s.btn, { borderColor: P.line, flex: 1 }]} onPress={doOverwrite} disabled={busy}>
                  <Text style={s.btnT}>Overwrite server</Text>
                </Pressable>
              </View>
            </>
          )}
          {busy && <ActivityIndicator color={a} style={{ marginTop: 12 }} />}
          {!!err && <View style={[s.banner, { borderColor: P.magenta + '66', backgroundColor: P.magenta + '14' }]}><Text style={[s.bannerT, { color: P.magenta }]}>{err}</Text></View>}
          {!!ok && <View style={[s.banner, { borderColor: P.jade + '66', backgroundColor: P.jade + '14' }]}><Text style={[s.bannerT, { color: P.jade }]}>{ok}</Text></View>}
        </View>

        <View style={[s.card, { marginTop: 14 }]}>
          <Row icon={url ? 'globe' : 'globe-outline'} label="MangaDex proxy" hint={url ? `Routing through ${url}` : 'Direct (no backend set)'} />
          <View style={s.sep} />
          <Row icon="time-outline" label="Last sync" hint={last || 'Never'} />
          {token && <Row icon="log-out-outline" label="Sign out" onPress={signOut} />}
        </View>
        <Text style={s.note}>The server URL does two jobs: it proxies MangaDex (CORS + CDN headers) and syncs your library. Sync moves library, progress, bookmarks and preferences between devices. Pages and covers stay on-device.</Text>
      </ScrollView>
      <Snack />
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: P.surface, borderRadius: 16, borderWidth: 1, borderColor: P.hair, padding: 14 },
  sep: { height: 1, backgroundColor: P.hair, marginVertical: 4 },
  lab: { color: P.dim, fontSize: 12.5, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  input: { color: P.text, fontSize: 14, backgroundColor: P.raised, borderWidth: 1, borderColor: P.line, borderRadius: 10, paddingHorizontal: 12, height: 42 },
  hint: { color: P.faint, fontSize: 11, marginTop: 6, lineHeight: 16 },
  btn: { height: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: P.text, fontSize: 13.5, fontWeight: '800' },
  banner: { marginTop: 12, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  bannerT: { fontSize: 12, fontWeight: '700', lineHeight: 17 },
  note: { color: P.faint, fontSize: 12, lineHeight: 18, marginTop: 14 },
});