// Córtex · Firebase (Auth + Firestore). Somente leitura nas coleções da Secretina.
// Escreve apenas em users/{uid}/cortex/* e users/{uid}/cortex_*.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, collection, getDocs, addDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// Estrutura inicial (sem dado pessoal). Gravada uma única vez se o documento não existir.
const DEFAULT_CONFIG = { versao: 1, areas: [
  { id:'fin', name:'Financeiro', color:'#B6FF3B', x:305, y:240, subs:[
    {id:'fluxo',name:'Fluxo de caixa'},{id:'contas',name:'Contas a pagar'},{id:'invest',name:'Investimentos'},{id:'patri',name:'Patrimônio'},{id:'empresas',name:'Empresas'}]},
  { id:'est', name:'Estudos', color:'#3FC8FF', x:695, y:240, subs:[
    {id:'cursos',name:'Cursos'},{id:'leituras',name:'Leituras'},{id:'cert',name:'Certificações'},{id:'idiomas',name:'Idiomas'}]},
  { id:'sau', name:'Saúde', color:'#FF375F', x:215, y:430, subs:[
    {id:'exames',name:'Exames'},{id:'trat',name:'Tratamentos'},{id:'melhorar',name:'Pontos a melhorar'},{id:'consultas',name:'Consultas'},{id:'suple',name:'Suplementos'}]},
  { id:'tra', name:'Trabalho', color:'#FFD60A', x:785, y:430, subs:[
    {id:'baruk',name:'Baruk Store'},{id:'oliveira',name:'Rep. Oliveira'},{id:'software',name:'Software'},{id:'molda',name:'Molda 3D'}]},
  { id:'esp', name:'Esportes', color:'#FF9F0A', x:335, y:585, subs:[
    {id:'treinos',name:'Treinos'},{id:'corpo',name:'Evolução corporal'},{id:'metas',name:'Metas'},{id:'personal',name:'Personal'}]},
  { id:'fam', name:'Família', color:'#C277FF', x:665, y:585, subs:[
    {id:'thais',name:'Thais'},{id:'joao',name:'João'},{id:'pais',name:'Pais'},{id:'datas',name:'Datas e eventos'},{id:'pets',name:'Pets'}]}
]};

const $ = id => document.getElementById(id);
const loginEl = $('login'), errEl = $('lErr');
const showErr = m => { errEl.textContent = m || ''; };
const MSG = {
  'auth/invalid-credential':'E-mail ou senha incorretos.', 'auth/invalid-email':'E-mail inválido.',
  'auth/too-many-requests':'Muitas tentativas. Aguarde um pouco.', 'auth/popup-closed-by-user':'Login cancelado.',
  'auth/unauthorized-domain':'Domínio não autorizado no Firebase Auth.', 'auth/network-request-failed':'Sem conexão.'
};
const errMsg = e => MSG[e.code] || `Erro: ${e.code || e.message}`;

if (!firebaseConfig.apiKey) {
  loginEl.hidden = false;
  showErr('Falta preencher firebase-config.js (apiKey e appId).');
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app), db = getFirestore(app);

  async function loadConfig(uid) {
    const ref = doc(db, 'users', uid, 'cortex', 'config');
    const snap = await getDoc(ref);
    if (snap.exists()) return snap.data();
    await setDoc(ref, DEFAULT_CONFIG);
    return DEFAULT_CONFIG;
  }

  // Exames (Saúde > Exames): users/{uid}/cortex_exames/{id}. Coleção própria do Córtex.
  const exCol = () => collection(db, 'users', auth.currentUser.uid, 'cortex_exames');
  window.cortexExames = {
    async list() {
      const snap = await getDocs(exCol());
      return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => String(x.data).localeCompare(String(y.data)));
    },
    async save(ex) {
      const ref = await addDoc(exCol(), { ...ex, criadoEm: new Date().toISOString() });
      return ref.id;
    },
    async remove(id) { await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'cortex_exames', id)); }
  };

  // Agenda: o Worker valida o ID token e só responde ao dono. URL pública, sem segredo.
  const AGENDA_URL = 'https://cortex-agenda.mycortex.workers.dev/';
  window.cortexLoadAgenda = async (dias = 14) => {
    if (!auth.currentUser) throw new Error('sem login');
    const token = await auth.currentUser.getIdToken();
    const r = await fetch(`${AGENDA_URL}?dias=${dias}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).motivo || ''; } catch {}
      throw new Error(r.status === 401 ? `não autorizado${m ? ' (' + m + ')' : ''}` : `erro ${r.status}`);
    }
    return r.json();
  };

  onAuthStateChanged(auth, async user => {
    if (!user) { loginEl.hidden = false; window.stopCortex && window.stopCortex(); return; }
    try {
      const cfg = await loadConfig(user.uid);
      loginEl.hidden = true; showErr('');
      window.startCortex(cfg);
    } catch (e) {
      loginEl.hidden = false;
      showErr(e.code === 'permission-denied'
        ? 'Sem permissão para ler users/{uid}/cortex/config. As regras do Firestore precisam liberar essa coleção.'
        : errMsg(e));
      console.error(e);
    }
  });

  $('loginForm').addEventListener('submit', async ev => {
    ev.preventDefault(); showErr('');
    try { await signInWithEmailAndPassword(auth, $('lEmail').value.trim(), $('lPass').value); }
    catch (e) { showErr(errMsg(e)); }
  });
  $('lGoogle').addEventListener('click', async () => {
    showErr('');
    try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) { showErr(errMsg(e)); }
  });
  $('logout').addEventListener('click', () => signOut(auth));
}
